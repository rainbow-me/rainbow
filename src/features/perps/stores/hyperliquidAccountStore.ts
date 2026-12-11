import { type OrderSuccessResponse } from '@nktkas/hyperliquid/api/exchange';
import { createQueryStore, createStoreActions } from '@storesjs/stores';
import { type Address } from 'viem';

import { USD_DECIMALS } from '@/features/currency/constants';
import type { OrderStatusResponse } from '@/features/perps/services/hyperliquid-exchange-client';
import { hlOpenOrdersStoreActions } from '@/features/perps/stores/hlOpenOrdersStore';
import { hlTradesStoreActions } from '@/features/perps/stores/hlTradesStore';
import { hyperliquidMarketsActions } from '@/features/perps/stores/hyperliquidMarketsStore';
import { truncateToDecimals } from '@/framework/core/safeMath';
import { time } from '@/framework/core/utils/time';
import { RainbowError } from '@/logger';

import { getHyperliquidAccountClient, getHyperliquidExchangeClient, useHyperliquidClients } from '../services';
import { type PerpMarketWithMetadata, type PerpPositionSide, type PerpsPosition, type TriggerOrder } from '../types';

type HyperliquidAccountActions = {
  getBalance: () => string;
  getValue: () => string;
  getPositions: () => Record<string, PerpsPosition>;
  getPosition: (symbol: string) => PerpsPosition | undefined;
  hasBalance: () => boolean;
};

type HyperliquidAccountParams = {
  address: Address | null;
};

type FetchHyperliquidAccountResponse = {
  positions: Record<string, PerpsPosition>;
  balance: string;
  value: string;
};

export const PERPS_EMPTY_ACCOUNT_DATA = Object.freeze({
  positions: {},
  balance: '0',
  value: '0',
});

export const useHyperliquidAccountStore = createQueryStore<
  FetchHyperliquidAccountResponse | null,
  HyperliquidAccountParams,
  HyperliquidAccountActions
>(
  {
    fetcher: fetchHyperliquidAccount,
    cacheTime: time.days(1),
    params: { address: $ => $(useHyperliquidClients).address },
    staleTime: time.seconds(10),
  },

  (_, get) => ({
    getBalance: () => {
      const balance = get().getData()?.balance;
      if (!balance) return PERPS_EMPTY_ACCOUNT_DATA.balance;
      return truncateToDecimals(balance, USD_DECIMALS);
    },
    getPosition: symbol => get().getData()?.positions[symbol],
    getPositions: () => get().getData()?.positions ?? PERPS_EMPTY_ACCOUNT_DATA.positions,
    getValue: () => get().getData()?.value ?? PERPS_EMPTY_ACCOUNT_DATA.value,
    hasBalance: () => Number(get().getBalance()) > 0,
  }),

  { storageKey: 'hyperliquidAccountStore' }
);

export const hyperliquidAccountActions = createStoreActions(useHyperliquidAccountStore, {
  cancelOrder,
  closePosition,
  createIsolatedMarginPosition,
  createTriggerOrder,
  withdraw,
});

export async function refetchHyperliquidBalance(): Promise<void> {
  await hyperliquidAccountActions.fetch(undefined, { force: true });
}

async function refetchHyperliquidStores(): Promise<void> {
  await Promise.allSettled([
    hlOpenOrdersStoreActions.fetch(undefined, { force: true }),
    hlTradesStoreActions.fetch(undefined, { force: true }),
    hyperliquidMarketsActions.fetch(undefined, { force: true }),
    hyperliquidAccountActions.fetch(undefined, { force: true }),
  ]);
}

async function fetchHyperliquidAccount(
  { address }: HyperliquidAccountParams,
  abortController: AbortController | null
): Promise<FetchHyperliquidAccountResponse | null> {
  if (!address) return null;
  const { balance, positions, value } = await getHyperliquidAccountClient().getPerpAccount(abortController?.signal);
  return {
    balance,
    positions,
    value,
  };
}

async function cancelOrder({ symbol, orderId }: { symbol: string; orderId: number }): Promise<void> {
  const market = getMarket(symbol);
  await getHyperliquidExchangeClient().cancelOrder({ assetId: market.id, orderId });
  await hlOpenOrdersStoreActions.fetch(undefined, { force: true });
}

async function closePosition({
  position,
  price,
  size,
}: {
  position: PerpsPosition;
  price: string;
  size: string;
}): Promise<OrderStatusResponse | undefined> {
  const market = getMarket(position.symbol);
  const result = await getHyperliquidExchangeClient().closePosition({
    assetId: market.id,
    price,
    sizeDecimals: market.decimals,
    size,
    position,
  });
  await refetchHyperliquidStores();
  return result;
}

async function createIsolatedMarginPosition({
  symbol,
  side,
  leverage,
  marginAmount,
  price,
  triggerOrders,
}: {
  symbol: string;
  side: PerpPositionSide;
  leverage: number;
  marginAmount: string;
  price: string;
  triggerOrders?: TriggerOrder[];
}): Promise<OrderSuccessResponse | void> {
  const market = getMarket(symbol);

  const result = await getHyperliquidExchangeClient().openIsolatedMarginPosition({
    assetId: market.id,
    leverage,
    marginAmount,
    price,
    side,
    sizeDecimals: market.decimals,
    triggerOrders,
  });

  await refetchHyperliquidStores();
  return result;
}

async function createTriggerOrder({ symbol, triggerOrder }: { symbol: string; triggerOrder: TriggerOrder }): Promise<void> {
  const market = getMarket(symbol);
  const position = useHyperliquidAccountStore.getState().getPosition(symbol);
  if (!position) {
    throw new RainbowError('[HyperliquidTradingActions] No open position for trigger order');
  }

  const positionSize = Math.abs(Number(position.size)).toString();

  await getHyperliquidExchangeClient().createTriggerOrder({
    assetId: market.id,
    side: position.side,
    triggerPrice: triggerOrder.price,
    type: triggerOrder.type,
    orderFraction: triggerOrder.orderFraction,
    positionSize,
    sizeDecimals: market.decimals,
  });

  await refetchHyperliquidStores();
}

export async function withdraw(amount: string): Promise<void> {
  await getHyperliquidExchangeClient().withdraw(amount);
}

function getMarket(symbol: string): PerpMarketWithMetadata {
  const market = hyperliquidMarketsActions.getMarket(symbol);
  if (!market) {
    throw new RainbowError('[HyperliquidTradingActions] Market not found');
  }
  return market;
}
