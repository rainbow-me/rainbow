import { useCallback, useEffect, useRef, useState } from 'react';

import BigNumber from 'bignumber.js';
import { runOnJS, runOnUI, useAnimatedReaction, useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { formatUnits } from 'viem';

import { SLIDER_COLLAPSED_HEIGHT, SLIDER_HEIGHT } from '@/__swaps__/screens/Swap/constants';
import { useSwapExecution } from '@/__swaps__/screens/Swap/hooks/useSwapExecution';
import { useSwapInputState, type SwapInputAsset, type SwapQuoteAdapter } from '@/__swaps__/screens/Swap/hooks/useSwapInputState';
import { NavigationSteps, useSwapNavigation } from '@/__swaps__/screens/Swap/hooks/useSwapNavigation';
import { useSwapNumberPad } from '@/__swaps__/screens/Swap/hooks/useSwapNumberPad';
import { type InputKeys } from '@/__swaps__/types/swap';
import { getUniqueId } from '@/entities/assetId';
import { TransactionStatus } from '@/entities/transactions/transaction';
import { type NativeCurrencyKey } from '@/features/currency/types';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { isSameRouteAsset, validateSwapReview, type SwapAsset } from '@/features/solana/core/swap';
import { executeMvpTrade, getSwapBalances, prepareSwapTrade } from '@/features/solana/data/mvpTrades';
import { getRelayV2Transaction } from '@/features/solana/data/pendingTransactions';
import { useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { type SolanaSwapSelection } from '@/features/solana/data/swapSelection';
import { type PreparedSwap } from '@/features/solana/data/swapTypes';
import { getEnabledSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { truncateToDecimals } from '@/framework/core/safeMath';
import { WrappedAlert as Alert } from '@/helpers/alert';
import * as i18n from '@/languages';
import { logger } from '@/logger';
import Navigation from '@/navigation/Navigation';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { type RelayExecutionId } from '@rainbow-me/solana-sdk';
import { type QuoteError } from '@rainbow-me/swaps';

// SDK execution handles stay on JS; worklets only receive identity, expiry and display amounts.
type RouteQuote = { executionId: RelayExecutionId; request: number; expiresAt: number };
type RouteInputAsset = SwapInputAsset & { route: SwapAsset };
const noQuotePrice = () => {
  'worklet';
  return null;
};
const onReceived = () => undefined;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Unable to complete the swap.');

function inputAsset(asset: SwapAsset, balance: bigint | undefined, price: number | undefined): RouteInputAsset {
  return {
    route: asset,
    uniqueId: asset.id,
    decimals: asset.decimals,
    maxSwappableAmount: balance === undefined ? '0' : formatUnits(balance, asset.decimals),
    nativePrice: price,
  };
}

export function useSolanaSwapController(selection: SolanaSwapSelection, currency: NativeCurrencyKey) {
  const [input, setInput] = useState(selection.inputAsset);
  const [output, setOutput] = useState(selection.outputAsset);
  const evmInputPrice = useUserAssetsStore(state =>
    input?.chain === 'evm'
      ? (input.asset.kind === 'native'
          ? state.getNativeAssetForChain(input.asset.chainId)
          : state.getUserAsset(getUniqueId(input.asset.address.toLowerCase(), input.asset.chainId))
        )?.native.price?.amount
      : undefined
  );
  const evmOutputPrice = useUserAssetsStore(state =>
    output?.chain === 'evm'
      ? (output.asset.kind === 'native'
          ? state.getNativeAssetForChain(output.asset.chainId)
          : state.getUserAsset(getUniqueId(output.asset.address.toLowerCase(), output.asset.chainId))
        )?.native.price?.amount
      : undefined
  );
  const { data: solanaBalances } = useSolanaWalletBalances();
  const solanaPrice = (asset: SwapAsset | null) => {
    if (
      !asset ||
      asset.chain !== 'solana' ||
      solanaBalances?.address !== selection.address ||
      solanaBalances.currency.toUpperCase() !== currency
    )
      return undefined;
    const balance = solanaBalances.balances.get(
      getUniqueId(asset.asset.kind === 'native' ? 'So11111111111111111111111111111111111111' : asset.asset.address, SOLANA_CHAIN_ID)
    );
    return balance?.native.balance.amount && new BigNumber(balance.balance.amount).gt(0)
      ? new BigNumber(balance.native.balance.amount).div(balance.balance.amount).toNumber()
      : undefined;
  };
  const inputPrice = input?.chain === 'evm' ? evmInputPrice : solanaPrice(input);
  const outputPrice = output?.chain === 'evm' ? evmOutputPrice : solanaPrice(output);
  const [picker, setPickerState] = useState<'input' | 'output' | null>(
    !selection.inputAsset ? 'input' : !selection.outputAsset ? 'output' : null
  );
  const [balances, setBalances] = useState<Partial<Record<string, bigint>>>({});
  const [trade, setTrade] = useState<PreparedSwap | null>(null);
  const acceptedTrade = useRef<PreparedSwap | null>(null);
  const prepared = useRef(new Map<RelayExecutionId, PreparedSwap>());
  const mounted = useRef(true);
  const request = useSharedValue(0);
  const inputProgress = useSharedValue(selection.inputAsset ? NavigationSteps.INPUT_ELEMENT_FOCUSED : NavigationSteps.TOKEN_LIST_FOCUSED);
  const outputProgress = useSharedValue(picker === 'output' ? NavigationSteps.TOKEN_LIST_FOCUSED : NavigationSteps.INPUT_ELEMENT_FOCUSED);
  const configProgress = useSharedValue<number>(NavigationSteps.INPUT_ELEMENT_FOCUSED);
  const focusedInput = useSharedValue<InputKeys>('inputAmount');
  const lastTypedInput = useSharedValue<InputKeys>('inputAmount');
  const isFetching = useSharedValue(false);
  const isQuoteStale = useSharedValue(0);
  const isSwapping = useSharedValue(false);
  const sliderPressProgress = useSharedValue(SLIDER_COLLAPSED_HEIGHT / SLIDER_HEIGHT);
  const sliderXPosition = useSharedValue(0);
  const quote = useSharedValue<RouteQuote | QuoteError | null>(null);
  const internalSelectedInputAsset = useSharedValue<RouteInputAsset | null>(input ? inputAsset(input, undefined, inputPrice) : null);
  const internalSelectedOutputAsset = useSharedValue<RouteInputAsset | null>(output ? inputAsset(output, undefined, outputPrice) : null);
  const degenMode = useSharedValue(false);
  const enabled = useDerivedValue(
    () =>
      !isSwapping.value && configProgress.value !== NavigationSteps.SHOW_REVIEW && inputProgress.value === 0 && outputProgress.value === 0
  );
  const [display, setDisplay] = useState({
    amount: selection.amount,
    outputAmount: '0',
    preparing: false,
    submitting: false,
    reviewing: false,
    error: null as string | null,
  });
  const invalidate = useCallback(() => {
    request.value += 1;
    quote.value = null;
    isQuoteStale.value = 1;
    configProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
    acceptedTrade.current = null;
    setTrade(null);
    prepared.current.clear();
  }, [request, quote, isQuoteStale, configProgress]);

  useEffect(() => {
    mounted.current = true;
    const pending = prepared.current;
    return () => {
      mounted.current = false;
      pending.clear();
    };
  }, []);

  const apply = useCallback(
    (data: RouteQuote | QuoteError | null) => {
      if (!mounted.current || !data || 'error' in data) return;
      const next = prepared.current.get(data.executionId);
      prepared.current.delete(data.executionId);
      if (next && data.request === request.value) {
        acceptedTrade.current = next;
        setTrade(next);
      }
    },
    [request]
  );
  const discard = useCallback((data: RouteQuote | QuoteError | null) => {
    if (data && !('error' in data)) prepared.current.delete(data.executionId);
  }, []);
  const clearTrade = () => {
    acceptedTrade.current = null;
    if (mounted.current) setTrade(null);
  };
  const quoteAdapter: SwapQuoteAdapter<RouteInputAsset, RouteQuote> = {
    enabled,
    async request({ inputAsset: selectedInput, outputAsset: selectedOutput, inputAmount }) {
      const source = selectedInput.value?.route;
      const destination = selectedOutput.value?.route;
      if (!source || !destination || isSameRouteAsset(source.asset, destination.asset)) return null;
      request.value += 1;
      const currentRequest = request.value;
      try {
        const next = await prepareSwapTrade(source, destination, String(inputAmount));
        if (!mounted.current || currentRequest !== request.value)
          return { data: { executionId: next.prepared.executionId, request: currentRequest, expiresAt: 0 } };
        prepared.current.set(next.prepared.executionId, next);
        return {
          data: {
            executionId: next.prepared.executionId,
            request: currentRequest,
            expiresAt: Number(next.prepared.review.expiresAt) * 1000,
          },
          outputAmount: formatUnits(next.prepared.review.output.amount, destination.decimals),
        };
      } catch (error) {
        if (currentRequest !== request.value) return { data: { error: true, message: messageOf(error), request: currentRequest } };
        logger.warn('[Solana swap]', { error: messageOf(error) });
        return { data: { error: true, message: messageOf(error), request: currentRequest } };
      }
    },
    getPrice: noQuotePrice,
    // The SDK requires whole token units; EVM's display-oriented slider can produce finer fractions.
    normalizeSliderAmount: (amount, asset) => {
      'worklet';
      return truncateToDecimals(amount, asset.decimals);
    },
    onApplied: apply,
    onDiscarded: discard,
    onReceived,
    onError: () => {
      'worklet';
      runOnJS(clearTrade)();
    },
    isCurrent: data => {
      'worklet';
      return !data || !('request' in data) || data.request === request.value;
    },
  };
  const SwapInputController = useSwapInputState({
    currentCurrency: currency,
    focusedInput,
    lastTypedInput,
    inputProgress,
    outputProgress,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isFetching,
    isQuoteStale,
    quote,
    sliderPressProgress,
    sliderXPosition,
    quoteAdapter,
    initialValues: {
      inputAsset: internalSelectedInputAsset.value,
      outputAsset: internalSelectedOutputAsset.value,
      inputAmount: selection.amount,
      inputNativeValue: '0',
      inputMethod: 'inputAmount',
      percentageToSell: 0,
    },
  });
  const { inputValues, quoteFetchingInterval, debouncedFetchQuote } = SwapInputController;
  useAnimatedReaction(
    () => ({
      amount: String(inputValues.value.inputAmount),
      outputAmount: String(inputValues.value.outputAmount),
      preparing: isFetching.value || !!isQuoteStale.value,
      submitting: isSwapping.value,
      reviewing: configProgress.value === NavigationSteps.SHOW_REVIEW,
      error: quote.value && 'error' in quote.value ? quote.value.message : null,
    }),
    (next, prev) => {
      if (
        !prev ||
        next.amount !== prev.amount ||
        next.outputAmount !== prev.outputAmount ||
        next.preparing !== prev.preparing ||
        next.submitting !== prev.submitting ||
        next.reviewing !== prev.reviewing ||
        next.error !== prev.error
      )
        runOnJS(setDisplay)(next);
    }
  );

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const account = getEnabledSolanaAccount();
        if (account.address !== selection.address) return;
        const result = await getSwapBalances(account, [...(input ? [input] : []), ...(output ? [output] : [])]);
        if (active) setBalances(current => ({ ...current, ...result }));
      } catch (error) {
        logger.warn('[Solana swap]', { error: messageOf(error) });
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [input, output, selection.address]);
  useEffect(() => {
    internalSelectedInputAsset.value = input ? inputAsset(input, balances[input.id], inputPrice) : null;
    internalSelectedOutputAsset.value = output ? inputAsset(output, balances[output.id], outputPrice) : null;
  }, [input, output, balances, inputPrice, outputPrice, internalSelectedInputAsset, internalSelectedOutputAsset]);

  const submit = async (executionId: RelayExecutionId) => {
    const trade = acceptedTrade.current;
    if (!trade || trade.prepared.executionId !== executionId || !mounted.current) {
      isSwapping.value = false;
      return;
    }
    try {
      validateSwapReview(trade);
      await executeMvpTrade(trade);
    } catch (error) {
      const queued = getRelayV2Transaction(trade.account.sourceEvmAddress, trade.prepared.executionId);
      if (mounted.current && (!queued || queued.status === TransactionStatus.failed))
        Alert.alert(i18n.t(i18n.l.swap.error_executing_swap), messageOf(error));
    } finally {
      if (mounted.current) {
        const queued = getRelayV2Transaction(trade.account.sourceEvmAddress, trade.prepared.executionId);
        if (queued && queued.status !== TransactionStatus.failed) Navigation.goBack();
        else {
          invalidate();
          debouncedFetchQuote();
        }
      }
      isSwapping.value = false;
    }
  };
  const executeSwap = useSwapExecution({
    configProgress,
    degenMode,
    isSwapping,
    quoteFetchingInterval,
    canExecute: () => {
      'worklet';
      return !!quote.value && !('error' in quote.value) && !isQuoteStale.value && quote.value.expiresAt > Date.now();
    },
    submit: () => {
      'worklet';
      if (quote.value && !('error' in quote.value)) runOnJS(submit)(quote.value.executionId);
    },
  });
  const swapInfo = useDerivedValue(() => ({
    areAllInputsZero: Number(inputValues.value.inputAmount) === 0,
    areBothAssetsSet: !!internalSelectedInputAsset.value && !!internalSelectedOutputAsset.value,
    isBridging: false,
  }));
  const navigation = useSwapNavigation({
    configProgress,
    executeSwap,
    inputProgress,
    outputProgress,
    isDegenMode: degenMode,
    quoteFetchingInterval,
    selectedInputAsset: internalSelectedInputAsset,
    selectedOutputAsset: internalSelectedOutputAsset,
    swapInfo,
  });
  const outputQuotesAreDisabled = useSharedValue(true);
  const numberPad = useSwapNumberPad({
    nativeCurrency: currency,
    SwapInputController,
    configProgress,
    focusedInput,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isQuoteStale,
    outputQuotesAreDisabled,
  });
  useEffect(() => {
    if (!trade) return;
    const timer = setTimeout(
      () => {
        if (!isSwapping.value) {
          invalidate();
          debouncedFetchQuote();
        }
      },
      Math.max(0, Number(trade.prepared.review.expiresAt) * 1000 - Date.now())
    );
    return () => clearTimeout(timer);
  }, [trade, invalidate, debouncedFetchQuote, isSwapping]);

  const changeAmount = (value: string) => {
    invalidate();
    SwapInputController.inputMethod.value = 'inputAmount';
    inputValues.value = { ...inputValues.value, inputAmount: value };
    debouncedFetchQuote();
  };
  const setPicker = (next: typeof picker) => {
    invalidate();
    quoteFetchingInterval.stop();
    inputProgress.value = next === 'input' ? NavigationSteps.TOKEN_LIST_FOCUSED : NavigationSteps.INPUT_ELEMENT_FOCUSED;
    outputProgress.value = next === 'output' ? NavigationSteps.TOKEN_LIST_FOCUSED : NavigationSteps.INPUT_ELEMENT_FOCUSED;
    setPickerState(next);
    if (!next) debouncedFetchQuote();
  };
  const choose = (asset: SwapAsset) => {
    invalidate();
    if (picker === 'input') {
      if (output && isSameRouteAsset(asset.asset, output.asset) && input) setOutput(input);
      setInput(asset);
      changeAmount('0');
    } else {
      if (input && isSameRouteAsset(asset.asset, input.asset)) {
        setInput(output);
        changeAmount('0');
      }
      setOutput(asset);
    }
    setPicker(null);
  };
  const startReview = () => {
    if (
      !trade ||
      !quote.value ||
      'error' in quote.value ||
      trade.prepared.executionId !== quote.value.executionId ||
      isQuoteStale.value ||
      isFetching.value
    )
      return;
    try {
      validateSwapReview(trade);
    } catch {
      invalidate();
      debouncedFetchQuote();
      return;
    }
    quoteFetchingInterval.stop();
    runOnUI(navigation.handleShowReview)();
  };
  return {
    input,
    output,
    inputEvmPrice: inputPrice,
    outputEvmPrice: outputPrice,
    picker,
    balances,
    trade,
    ...display,
    locked: display.submitting,
    invalidate,
    changeAmount,
    setPicker,
    choose,
    startReview,
    submit: () => runOnUI(executeSwap)(),
    edit: () => {
      invalidate();
      debouncedFetchQuote();
    },
    SwapInputController,
    numberPad,
    isFetching,
    isQuoteStale,
    sliderXPosition,
    sliderPressProgress,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    swapInfo,
  };
}
