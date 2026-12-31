import { useEffect, useRef, useState } from 'react';

import BigNumber from 'bignumber.js';
import { runOnJS, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { formatUnits } from 'viem';

import { type SwapQuoteAdapter } from '@/__swaps__/screens/Swap/hooks/useSwapInputState';
import { dismissSwapSheet } from '@/__swaps__/screens/Swap/utils/dismissSwapSheet';
import { type SelectedSwapAsset } from '@/__swaps__/types/assets';
import { trackSwapEvent } from '@/__swaps__/utils/trackSwapEvent';
import { analytics } from '@/analytics';
import { TransactionStatus } from '@/entities/transactions/transaction';
import { useCurrencyConversionStore } from '@/features/currency/stores/currencyConversionStore';
import { type NativeCurrencyKey } from '@/features/currency/types';
import { validateSwapReview } from '@/features/solana/core/swap';
import { divWorklet, mulWorklet } from '@/framework/core/safeMath';
import { WrappedAlert as Alert } from '@/helpers/alert';
import useLatestCallback from '@/hooks/useLatestCallback';
import * as i18n from '@/languages';
import { logger } from '@/logger';
import { swapsStore } from '@/state/swaps/swapsStore';
import { type RelayExecutionId } from '@rainbow-me/solana-sdk';
import { type CrosschainQuote, type Quote, type QuoteError } from '@rainbow-me/swaps';

import { executeMvpTrade, prepareSwapTrade } from '../data/mvpTrades';
import { getRelayV2Transaction } from '../data/pendingTransactions';
import { type PreparedSwap } from '../data/swapTypes';

// Prepared SDK executions stay on JS; worklets carry identity, expiry and display pricing.
export type SdkSwapQuote = {
  executionId: RelayExecutionId;
  request: number;
  expiresAt: number;
  inputAssetId: string;
  outputAssetId: string;
  outputPrice: number | null;
  hasEnoughFundsForGas: boolean;
  /** Network fee the wallet pays out of the input asset, in whole units. */
  inputGasFee: string;
  /** Account rent and minimum balance the wallet needs besides the fee, when it pays them in the input asset, in whole units. */
  inputAccountReserve: string;
};
export type SwapQuote = Quote | CrosschainQuote | SdkSwapQuote;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Unable to complete the swap.');

export function useSolanaSwapExecution({
  active,
  currentCurrency,
  solanaAddress,
  isSwapping,
  goBackOnSwapSubmit,
  onRetry,
}: {
  active: boolean;
  currentCurrency: NativeCurrencyKey;
  solanaAddress: string | null;
  isSwapping: SharedValue<boolean>;
  goBackOnSwapSubmit?: boolean;
  onRetry: () => void;
}) {
  const [trade, setTrade] = useState<PreparedSwap | null>(null);
  const accepted = useRef<PreparedSwap | null>(null);
  const prepared = useRef(new Map<RelayExecutionId, PreparedSwap>());
  const mounted = useRef(true);
  // JS owns request IDs; shared-value writes reach the UI asynchronously.
  const requestId = useRef(0);
  const uiRequestId = useSharedValue(0);
  const invalidate = useLatestCallback(() => {
    requestId.current += 1;
    uiRequestId.value = requestId.current;
    accepted.current = null;
    prepared.current.clear();
    setTrade(null);
  });
  useEffect(() => {
    mounted.current = true;
    const pending = prepared.current;
    return () => {
      mounted.current = false;
      requestId.current += 1;
      uiRequestId.value = requestId.current;
      accepted.current = null;
      pending.clear();
    };
  }, [uiRequestId]);

  const clearTrade = useLatestCallback(() => {
    accepted.current = null;
    if (mounted.current) setTrade(null);
  });
  const quoteAdapter = {
    request: useLatestCallback(async ({ inputAsset, outputAsset, inputAmount }) => {
      const source = inputAsset.value;
      const destination = outputAsset.value;
      if (!active || !source || !destination || !solanaAddress || source.uniqueId === destination.uniqueId) return null;
      requestId.current += 1;
      const currentRequest = requestId.current;
      uiRequestId.value = currentRequest;
      try {
        const [next, conversion] = await Promise.all([
          // Slider and flipped amounts can have more decimals than the token. Round down so the swap never exceeds the amount shown.
          prepareSwapTrade(source, destination, new BigNumber(inputAmount).decimalPlaces(source.decimals, BigNumber.ROUND_DOWN).toFixed()),
          useCurrencyConversionStore.getState().fetch({ toCurrency: currentCurrency }),
        ]);
        const outputAmount = formatUnits(next.prepared.review.output.amount, destination.decimals);
        const amountUsd = next.prepared.review.output.amountUsd;
        const rate =
          conversion?.usdToNativeCurrencyConversionRate ??
          useCurrencyConversionStore.getState().getData({ toCurrency: currentCurrency })?.usdToNativeCurrencyConversionRate;
        const outputPrice =
          amountUsd !== undefined && rate !== undefined ? Number(divWorklet(mulWorklet(amountUsd, rate), outputAmount)) : null;
        const data = {
          executionId: next.prepared.executionId,
          request: currentRequest,
          expiresAt: Number(next.prepared.review.expiresAt) * 1000,
          inputAssetId: source.uniqueId,
          outputAssetId: destination.uniqueId,
          outputPrice,
          hasEnoughFundsForGas: next.hasEnoughFundsForGas,
          inputGasFee: source.isNativeAsset ? formatUnits(next.networkFee, source.decimals) : '0',
          inputAccountReserve: source.isNativeAsset ? formatUnits(next.accountReserve, source.decimals) : '0',
        };
        if (mounted.current && currentRequest === requestId.current) prepared.current.set(data.executionId, next);
        return { data, outputAmount, outputPrice };
      } catch (error) {
        logger.warn('[Solana swap]', { error: messageOf(error) });
        return { data: { error: true, message: messageOf(error), request: currentRequest } };
      }
    }),
    getPrice: (asset, quote: { readonly value: SwapQuote | QuoteError | null }, side) => {
      'worklet';
      const data = quote.value;
      return side === 'output' &&
        data &&
        'executionId' in data &&
        data.request === uiRequestId.value &&
        asset.value?.uniqueId === data.outputAssetId
        ? data.outputPrice
        : null;
    },
    isCurrent: data => {
      'worklet';
      return !data || !('request' in data) || data.request === uiRequestId.value;
    },
    onApplied: data => {
      if (!mounted.current || !data || 'error' in data) return;
      const next = prepared.current.get(data.executionId);
      prepared.current.delete(data.executionId);
      if (next && data.request === requestId.current) {
        accepted.current = next;
        setTrade(next);
      }
    },
    onDiscarded: data => {
      if (data && !('error' in data)) prepared.current.delete(data.executionId);
    },
    onReceived: () => undefined,
    onError: () => {
      'worklet';
      runOnJS(clearTrade)();
    },
  } satisfies SwapQuoteAdapter<SelectedSwapAsset, SdkSwapQuote>;

  const submit = useLatestCallback(async (executionId: RelayExecutionId) => {
    const execution = accepted.current;
    // A new quote can be accepted before React shows it. Only submit the one on screen, so the user has seen who pays for gas.
    if (!active || !execution || execution !== trade || execution.prepared.executionId !== executionId || !mounted.current) {
      isSwapping.value = false;
      return;
    }
    let errorMessage: string | undefined;
    const isSubmitted = () => {
      const queued = getRelayV2Transaction(execution.account.sourceEvmAddress, execution.prepared.executionId);
      return !!queued && queued.status !== TransactionStatus.failed;
    };
    try {
      validateSwapReview(execution);
      await executeMvpTrade(execution);
      swapsStore.getState().addRecentSwap(execution.outputAsset);
    } catch (error) {
      errorMessage = messageOf(error);
      if (mounted.current && !isSubmitted()) Alert.alert(i18n.t(i18n.l.swap.error_executing_swap), errorMessage);
    } finally {
      const submitted = isSubmitted();
      if (mounted.current) {
        if (submitted) dismissSwapSheet(goBackOnSwapSubmit);
        else onRetry();
      }
      isSwapping.value = false;

      const { inputAsset, outputAsset, input, prepared } = execution;
      const event = {
        degenMode: false,
        isHardwareWallet: false,
        parameters: {
          assetToBuy: outputAsset,
          assetToSell: inputAsset,
          quote: {
            sellAmount: input.toString(),
            buyAmount: prepared.review.output.amount.toString(),
            tradeAmountUSD: prepared.review.output.amountUsd,
          },
        },
        type: inputAsset.chainId === outputAsset.chainId ? ('swap' as const) : ('crosschainSwap' as const),
      };
      if (submitted) trackSwapEvent(analytics.event.swapsSubmitted, event);
      else trackSwapEvent(analytics.event.swapsFailed, { ...event, errorMessage: errorMessage ?? 'The swap was not submitted.' });
    }
  });
  const canExecute = (quote: SwapQuote | QuoteError | null) => {
    'worklet';
    return (
      !!quote && 'executionId' in quote && quote.request === uiRequestId.value && quote.hasEnoughFundsForGas && quote.expiresAt > Date.now()
    );
  };
  return { trade, quoteAdapter, invalidate, canExecute, submit };
}
