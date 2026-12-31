import { type ClobClient, type Trade } from '@polymarket/clob-client-v2';

import { analytics } from '@/analytics';
import { PolymarketTransactionFailedError } from '@/features/polymarket/errors';
import { type PolymarketBalanceUpdate } from '@/features/polymarket/stores/polymarketBalanceStore';
import { type PolymarketOrderDetails, type SportsOrderDetails } from '@/features/polymarket/stores/polymarketOrderDetailsStore';
import {
  polymarketPositionsActions,
  type PolymarketBuyPositionUpdate,
  type PolymarketPositionUpdate,
} from '@/features/polymarket/stores/polymarketPositionsStore';
import { type PolymarketOrderAmounts, type PolymarketPosition, type SuccessfulOrderResult } from '@/features/polymarket/types';
import { collectPolymarketTradeFee } from '@/features/polymarket/utils/collectPolymarketTradeFee';
import { awaitPolygonConfirmation } from '@/features/polymarket/utils/confirmation';
import { type PolymarketWallet } from '@/features/polymarket/utils/polymarketWallet';
import { refetchPolymarketStores } from '@/features/polymarket/utils/refetchPolymarketStores';
import { fetchTeamsForEvent } from '@/features/polymarket/utils/sports';
import { processRawPolymarketEvent } from '@/features/polymarket/utils/transforms';
import { divWorklet, greaterThanWorklet, mulWorklet } from '@/framework/core/safeMath';
import { time } from '@/framework/core/utils/time';
import { add, isEqual, subtract } from '@/helpers/utilities';
import { ensureError, logger, RainbowError } from '@/logger';
import { delay } from '@/utils/delay';
import { withTimeout } from '@/utils/promise';

// ============ Types ========================================================== //

export type OrderQuote = {
  expectedAmounts: PolymarketOrderAmounts;
  quotedTotalFeeUsd: string;
  quotedRainbowFeeUsd: string;
  bestPriceUsd: string;
  orderPriceUsd: string;
  spread: string;
};

export type OrderContext = OrderQuote & { eventSlug: string; marketSlug: string; outcome: string; tokenId: string } & (
    | ({ side: 'buy'; positionUpdate: PolymarketBuyPositionUpdate } & (PolymarketOrderDetails | SportsOrderDetails))
    | { side: 'sell'; position: PolymarketPosition }
  );

type OrderFill = {
  amounts: PolymarketOrderAmounts;
  tradeIds: string[];
  transactionHashes?: string[];
};

/** An accepted submission and any delayed fill still being observed. */
export type AcceptedOrder = { response: SuccessfulOrderResult; pendingFill?: Promise<OrderFill> };

type PolymarketOrderMatch = { amounts: PolymarketOrderAmounts; status: 'matched' } | { status: 'failed' } | { status: 'unresolved' };

// ============ Constants ====================================================== //

const POLL_INTERVAL = time.seconds(1);
const POLL_TIMEOUT = time.minutes(2);

const TERMINAL_FAILURE_STATUSES = new Set(['canceled', 'canceled_market_resolved', 'expired', 'failed', 'invalid', 'rejected']);

// ============ Accepted Orders ================================================ //

/**
 * Publishes position and balance estimates, then reconciles settlement and fees.
 * Delayed orders await their fill before publication; Sports positions also await presentation data.
 */
export async function reconcileAcceptedPolymarketOrder({
  order,
  balanceUpdate,
  client,
  context,
  wallet,
}: {
  order: AcceptedOrder;
  balanceUpdate: PolymarketBalanceUpdate;
  client: ClobClient;
  context: OrderContext;
  wallet: PolymarketWallet;
}): Promise<void> {
  const orderResult = order.response;
  let fill: OrderFill | undefined;

  try {
    if (order.pendingFill) fill = await order.pendingFill;
  } catch (error) {
    if (context.side === 'buy') context.positionUpdate.discard();
    balanceUpdate.discard();

    await refetchPolymarketStores(wallet.address);
    logger.error(new RainbowError('[polymarket] Could not confirm delayed order', ensureError(error)));
    return;
  }

  const acceptedAmounts = fill?.amounts ?? getMatchedAmountsFromAcceptedOrder(orderResult, context.side);
  const expectedAmounts = acceptedAmounts ?? context.expectedAmounts;
  const proxyAddress = wallet.address;

  publishAcceptedBalance(balanceUpdate, context, expectedAmounts);

  try {
    const positionUpdate = await publishAcceptedPosition(context, expectedAmounts);

    void refetchPolymarketStores(proxyAddress);

    const match = await resolveOrderMatch(client, orderResult, context, acceptedAmounts, fill);

    if (match.status === 'failed') {
      positionUpdate?.discard();
      balanceUpdate.discard();
      await refetchPolymarketStores(proxyAddress);
      return;
    }

    if (match.status === 'unresolved') {
      await refetchPolymarketStores(proxyAddress);
      return;
    }

    let principalAdjustmentUsd: string;

    if (context.side === 'buy') {
      if (!acceptedAmounts) context.positionUpdate.amend(match.amounts);
      principalAdjustmentUsd = subtract(expectedAmounts.usd, match.amounts.usd);
    } else {
      principalAdjustmentUsd = subtract(match.amounts.usd, expectedAmounts.usd);
    }

    const feeCollection = collectPolymarketTradeFee({
      matchedAmounts: match.amounts,
      orderId: orderResult.orderID,
      quotedFeeUsd: context.quotedRainbowFeeUsd,
      side: context.side,
      tokenId: context.tokenId,
      wallet,
    });

    trackMatchedOrderAnalytics(context, match.amounts);

    const collectedFeeUsd = await feeCollection;
    if (collectedFeeUsd === undefined) return;

    const feeAdjustmentUsd = subtract(context.quotedRainbowFeeUsd, collectedFeeUsd);
    balanceUpdate.finalize(add(principalAdjustmentUsd, feeAdjustmentUsd));

    await refetchPolymarketStores(proxyAddress);
  } catch (error) {
    logger.error(new RainbowError('[polymarketOrderReconciliation] Error reconciling accepted order', ensureError(error)));
  }
}

/**
 * Reads a usable fill from the accepted order response, preserving buy/sell amount units.
 */
function getMatchedAmountsFromAcceptedOrder(orderResult: SuccessfulOrderResult, side: 'buy' | 'sell'): PolymarketOrderAmounts | undefined {
  if (orderResult.status?.toLowerCase() !== 'matched') return undefined;

  const amounts =
    side === 'buy'
      ? { tokens: orderResult.takingAmount, usd: orderResult.makingAmount }
      : { tokens: orderResult.makingAmount, usd: orderResult.takingAmount };

  return greaterThanWorklet(amounts.tokens, '0') && greaterThanWorklet(amounts.usd, '0') ? amounts : undefined;
}

// ============ Optimistic Updates ============================================= //

function publishAcceptedBalance(balanceUpdate: PolymarketBalanceUpdate, context: OrderContext, amounts: PolymarketOrderAmounts): void {
  try {
    const deltaUsd =
      context.side === 'buy'
        ? subtract('0', add(amounts.usd, context.quotedTotalFeeUsd))
        : subtract(amounts.usd, context.quotedTotalFeeUsd);

    balanceUpdate.apply(deltaUsd);
  } catch (error) {
    logger.error(new RainbowError('[polymarketOrderReconciliation] Error publishing accepted balance', ensureError(error)));
  }
}

async function publishAcceptedPosition(
  context: OrderContext,
  amounts: PolymarketOrderAmounts
): Promise<PolymarketPositionUpdate | undefined> {
  let positionUpdate: PolymarketPositionUpdate | undefined;

  try {
    if (context.side === 'buy') {
      positionUpdate = context.positionUpdate;

      const details = isSportsOrderDetails(context) ? await loadSportsPositionDetails(context) : context;
      context.positionUpdate.publish(details, amounts);
    } else {
      positionUpdate = polymarketPositionsActions.remove(context.position);
    }
  } catch (error) {
    positionUpdate?.discard();

    logger.error(new RainbowError('[polymarketOrderReconciliation] Error publishing accepted position', ensureError(error)));
  }

  return positionUpdate;
}

async function loadSportsPositionDetails({ event: rawEvent, outcomeIndex }: SportsOrderDetails): Promise<PolymarketOrderDetails> {
  const [event, teams] = await Promise.all([processRawPolymarketEvent(rawEvent), fetchTeamsForEvent(rawEvent)]);
  return { event: { ...event, teams }, market: event.markets[0], outcomeIndex };
}

function isSportsOrderDetails(details: PolymarketOrderDetails | SportsOrderDetails): details is SportsOrderDetails {
  return !('color' in details.market);
}

// ============ Order Matching ================================================= //

/**
 * Waits out the market's matching delay, then reads the execution amounts from
 * the order's trades. The sheet and reconciliation share this promise so polling
 * continues if the sheet closes before the fill is visible.
 */
export async function waitForDelayedOrder(client: ClobClient, orderId: string, market: string, secondsDelay: number): Promise<OrderFill> {
  if (secondsDelay > 0) await delay(time.seconds(secondsDelay));

  const deadline = Date.now() + POLL_TIMEOUT;
  const timeoutMessage = `Polymarket order ${orderId} was not confirmed`;
  let interval = 250;

  while (Date.now() < deadline) {
    const order = await withTimeout(
      client.getOrder(orderId).catch(() => null),
      deadline - Date.now(),
      timeoutMessage
    );

    const status = typeof order?.status === 'string' ? order.status.toLowerCase() : undefined;
    if (status && TERMINAL_FAILURE_STATUSES.has(status)) {
      throw new RainbowError(`Polymarket order ${orderId} was ${status}`);
    }

    if (Date.now() >= deadline) break;

    if (!status || status === 'matched') {
      const trades = await withTimeout(
        client.getTrades({ market }).catch(() => undefined),
        deadline - Date.now(),
        timeoutMessage
      );

      const fill = trades && getOrderFill(orderId, trades, order?.size_matched);
      if (fill === 'failed') throw new RainbowError(`Polymarket order ${orderId} failed`);
      if (fill) return fill;
    }

    await delay(Math.min(interval, deadline - Date.now()));
    interval = Math.min(interval * 2, time.seconds(4));
  }

  throw new RainbowError(timeoutMessage);
}

function getOrderFill(orderId: string, trades: Trade[], sizeMatched: string | undefined): OrderFill | 'failed' | undefined {
  let fill: OrderFill | undefined;

  for (const trade of trades) {
    if (trade.taker_order_id !== orderId) continue;

    const status = trade.status.toUpperCase();
    if (status === 'FAILED') return 'failed';

    fill ??= { amounts: { tokens: '0', usd: '0' }, tradeIds: [], transactionHashes: [] };
    fill.tradeIds.push(trade.id);
    if (trade.transaction_hash && status !== 'RETRYING') {
      fill.transactionHashes?.push(trade.transaction_hash);
    } else {
      fill.transactionHashes = undefined;
    }

    fill.amounts.tokens = add(fill.amounts.tokens, trade.size);
    if (!trade.maker_orders?.length) {
      fill.amounts.usd = add(fill.amounts.usd, mulWorklet(trade.size, trade.price));
      continue;
    }

    for (const maker of trade.maker_orders) {
      const price = maker.asset_id === trade.asset_id ? maker.price : subtract('1', maker.price);
      fill.amounts.usd = add(fill.amounts.usd, mulWorklet(maker.matched_amount, price));
    }
  }

  // When the order is visible, its matched size tells us whether we have all its trades.
  if (fill && sizeMatched && !isEqual(fill.amounts.tokens, sizeMatched)) return undefined;
  return fill;
}

async function resolveOrderMatch(
  client: ClobClient,
  orderResult: SuccessfulOrderResult,
  context: OrderContext,
  acceptedAmounts: PolymarketOrderAmounts | undefined,
  fill: OrderFill | undefined
): Promise<PolymarketOrderMatch> {
  const orderId = orderResult.orderID;
  const deadline = Date.now() + POLL_TIMEOUT;
  let status = fill ? 'matched' : (orderResult.status?.toLowerCase() ?? '');

  try {
    const acceptedHashes = fill ? fill.transactionHashes : orderResult.transactionsHashes;
    if (acceptedAmounts && acceptedHashes?.length && (await confirmOrderSettlement(acceptedHashes))) {
      return { amounts: acceptedAmounts, status: 'matched' };
    }

    const tradeIds = fill?.tradeIds ?? orderResult.tradeIDs?.filter(id => id.length > 0);
    let match: OrderFill | undefined = acceptedAmounts && tradeIds?.length ? { amounts: acceptedAmounts, tradeIds } : undefined;

    while (!match && Date.now() < deadline) {
      const order = await client.getOrder(orderId);
      if (typeof order?.status === 'string') status = order.status.toLowerCase();

      if (TERMINAL_FAILURE_STATUSES.has(status)) return failedOrderMatch(context, orderId, status);

      if (order?.market && status === 'matched') {
        const trades = await client.getTrades({ market: order.market });
        const orderFill = getOrderFill(orderId, trades, order.size_matched);
        if (orderFill === 'failed') return failedOrderMatch(context, orderId, orderFill);
        match = orderFill;
      }

      if (!match) await delay(POLL_INTERVAL);
    }

    if (match) {
      const settlement = await waitForSettlement(client, match, deadline);
      if (settlement === 'failed') return failedOrderMatch(context, orderId, settlement);
      if (settlement === 'confirmed') {
        return { amounts: acceptedAmounts ?? match.amounts, status: 'matched' };
      }
    }

    trackOrderMatchFailedAnalytics(context, { orderId, reason: 'timeout', status });
    return { status: 'unresolved' };
  } catch (e) {
    trackOrderMatchFailedAnalytics(context, { orderId, reason: 'error', status, errorMessage: ensureError(e).message });
    return { status: 'unresolved' };
  }
}

function failedOrderMatch(context: OrderContext, orderId: string, status: string): PolymarketOrderMatch {
  trackOrderMatchFailedAnalytics(context, { orderId, reason: status, status });
  return { status: 'failed' };
}

// ============ Settlement ===================================================== //

/**
 * A reverted transaction can be replaced. Follow the same trades until all
 * receipts confirm, a trade fails, or the order's polling deadline expires.
 */
async function waitForSettlement(client: ClobClient, fill: OrderFill, deadline: number): Promise<'confirmed' | 'failed' | 'timeout'> {
  if (fill.transactionHashes && (await confirmOrderSettlement(fill.transactionHashes))) return 'confirmed';

  while (Date.now() < deadline) {
    const trades = await Promise.all(
      fill.tradeIds.map(async id => {
        const page = await client.getTrades({ id }, true);
        return page.find(trade => trade.id === id);
      })
    );

    const hashes: string[] = [];
    for (const trade of trades) {
      if (!trade) continue;

      const status = trade.status.toUpperCase();
      if (status === 'FAILED') return 'failed';
      if (status !== 'RETRYING' && trade.transaction_hash) hashes.push(trade.transaction_hash);
    }

    if (hashes.length === trades.length && (await confirmOrderSettlement(hashes))) return 'confirmed';

    await delay(POLL_INTERVAL);
  }

  return 'timeout';
}

async function confirmOrderSettlement(transactionHashes: readonly string[]): Promise<boolean> {
  try {
    const confirmations: Promise<void>[] = [];
    for (const hash of transactionHashes) if (hash) confirmations.push(awaitPolygonConfirmation(hash));
    if (!confirmations.length) return false;

    await Promise.all(confirmations);

    return true;
  } catch (error) {
    if (error instanceof PolymarketTransactionFailedError) return false;
    throw error;
  }
}

// ============ Analytics ====================================================== //

function trackMatchedOrderAnalytics(context: OrderContext, amounts: PolymarketOrderAmounts): void {
  analytics.track(analytics.event.predictionsPlaceOrder, {
    eventSlug: context.eventSlug,
    marketSlug: context.marketSlug,
    outcome: context.outcome,
    orderAmountUsd: Number(amounts.usd),
    feeAmountUsd: Number(context.quotedTotalFeeUsd),
    tokenAmount: Number(amounts.tokens),
    tokenId: context.tokenId,
    side: context.side,
    spread: Number(context.spread),
    bestPriceUsd: Number(context.bestPriceUsd),
    orderPriceUsd: Number(context.orderPriceUsd),
    averagePriceUsd: Number(divWorklet(amounts.usd, amounts.tokens)),
  });
}

function trackOrderMatchFailedAnalytics(
  context: OrderContext,
  failure: { orderId: string; reason: string; status: string; errorMessage?: string }
): void {
  analytics.track(analytics.event.predictionsOrderMatchFailed, {
    ...failure,
    eventSlug: context.eventSlug,
    marketSlug: context.marketSlug,
    outcome: context.outcome,
    tokenId: context.tokenId,
    side: context.side,
  });
}
