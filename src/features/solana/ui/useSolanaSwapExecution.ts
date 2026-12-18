import { useEffect, useRef, useState } from 'react';

import { runOnJS, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { formatUnits } from 'viem';

import { type SwapQuoteAdapter } from '@/__swaps__/screens/Swap/hooks/useSwapInputState';
import { NavigationSteps } from '@/__swaps__/screens/Swap/hooks/useSwapNavigation';
import { type SelectedSwapAsset } from '@/__swaps__/types/assets';
import { TransactionStatus } from '@/entities/transactions/transaction';
import { validateSwapReview } from '@/features/solana/core/swap';
import { WrappedAlert as Alert } from '@/helpers/alert';
import useLatestCallback from '@/hooks/useLatestCallback';
import * as i18n from '@/languages';
import { logger } from '@/logger';
import Navigation from '@/navigation/Navigation';
import { swapsStore } from '@/state/swaps/swapsStore';
import { type RelayExecutionId } from '@rainbow-me/solana-sdk';
import { type CrosschainQuote, type Quote, type QuoteError } from '@rainbow-me/swaps';

import { executeMvpTrade, prepareSwapTrade } from '../data/mvpTrades';
import { getRelayV2Transaction } from '../data/pendingTransactions';
import { type PreparedSwap } from '../data/swapTypes';

// Prepared SDK executions stay on JS; worklets carry only identity and expiry.
export type SdkSwapQuote = { executionId: RelayExecutionId; request: number; expiresAt: number };
export type SwapQuote = Quote | CrosschainQuote | SdkSwapQuote;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Unable to complete the swap.');

export function useSolanaSwapExecution({
  active,
  accountKey,
  solanaAddress,
  isSwapping,
  isQuoteStale,
  configProgress,
  invalidateQuote,
  refreshQuote,
}: {
  active: boolean;
  accountKey: string;
  solanaAddress: string | null;
  isSwapping: SharedValue<boolean>;
  isQuoteStale: SharedValue<number>;
  configProgress: SharedValue<number>;
  invalidateQuote: () => void;
  refreshQuote: () => void;
}) {
  const refresh = useLatestCallback(refreshQuote);
  const [trade, setTrade] = useState<PreparedSwap | null>(null);
  const accepted = useRef<PreparedSwap | null>(null);
  const prepared = useRef(new Map<RelayExecutionId, PreparedSwap>());
  const mounted = useRef(true);
  const previousIdentity = useRef({ active, accountKey, solanaAddress });
  // JS owns request IDs; shared-value writes reach the UI asynchronously.
  const requestId = useRef(0);
  const uiRequestId = useSharedValue(0);
  const invalidate = useLatestCallback(() => {
    requestId.current += 1;
    uiRequestId.value = requestId.current;
    accepted.current = null;
    prepared.current.clear();
    setTrade(null);
    if (active) {
      invalidateQuote();
      isQuoteStale.value = 1;
      configProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
    }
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
  useEffect(() => {
    const previous = previousIdentity.current;
    previousIdentity.current = { active, accountKey, solanaAddress };
    if (previous.active === active && previous.accountKey === accountKey && previous.solanaAddress === solanaAddress) return;
    invalidate();
    if (active) refresh();
  }, [active, accountKey, solanaAddress, invalidate, refresh]);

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
        const next = await prepareSwapTrade(source, destination, String(inputAmount));
        const data = {
          executionId: next.prepared.executionId,
          request: currentRequest,
          expiresAt: Number(next.prepared.review.expiresAt) * 1000,
        };
        if (mounted.current && currentRequest === requestId.current) prepared.current.set(data.executionId, next);
        return { data, outputAmount: formatUnits(next.prepared.review.output.amount, destination.decimals) };
      } catch (error) {
        logger.warn('[Solana swap]', { error: messageOf(error) });
        return { data: { error: true, message: messageOf(error), request: currentRequest } };
      }
    }),
    getPrice: () => {
      'worklet';
      return null;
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
  useEffect(() => {
    if (!trade) return;
    const timer = setTimeout(
      () => {
        if (!isSwapping.value) {
          invalidate();
          refresh();
        }
      },
      Math.max(0, Number(trade.prepared.review.expiresAt) * 1000 - Date.now())
    );
    return () => clearTimeout(timer);
  }, [trade, invalidate, refresh, isSwapping]);

  const submit = useLatestCallback(async (executionId: RelayExecutionId) => {
    const execution = accepted.current;
    if (!active || !execution || execution.prepared.executionId !== executionId || !mounted.current) {
      isSwapping.value = false;
      return;
    }
    try {
      validateSwapReview(execution);
      await executeMvpTrade(execution);
      swapsStore.getState().addRecentSwap(execution.outputAsset);
    } catch (error) {
      const queued = getRelayV2Transaction(execution.account.sourceEvmAddress, execution.prepared.executionId);
      if (mounted.current && (!queued || queued.status === TransactionStatus.failed))
        Alert.alert(i18n.t(i18n.l.swap.error_executing_swap), messageOf(error));
    } finally {
      if (mounted.current) {
        const queued = getRelayV2Transaction(execution.account.sourceEvmAddress, execution.prepared.executionId);
        if (queued && queued.status !== TransactionStatus.failed) Navigation.goBack();
        else {
          invalidate();
          refresh();
        }
      }
      isSwapping.value = false;
    }
  });
  const canExecute = (quote: SwapQuote | QuoteError | null) => {
    'worklet';
    return !!quote && 'executionId' in quote && quote.request === uiRequestId.value && !isQuoteStale.value && quote.expiresAt > Date.now();
  };
  return { trade, quoteAdapter, invalidate, canExecute, submit };
}
