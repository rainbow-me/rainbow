import { useCallback, useEffect, useRef, useState } from 'react';
import { type TextInput } from 'react-native';

import { runOnJS, runOnUI, useAnimatedReaction, useAnimatedRef, useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { formatUnits } from 'viem';

import { REVIEW_SHEET_HEIGHT, SLIDER_COLLAPSED_HEIGHT, SLIDER_HEIGHT } from '@/__swaps__/screens/Swap/constants';
import { useAnimatedSwapStyles } from '@/__swaps__/screens/Swap/hooks/useAnimatedSwapStyles';
import { useSwapExecution } from '@/__swaps__/screens/Swap/hooks/useSwapExecution';
import { useSwapInputState, type SwapInputAsset, type SwapQuoteAdapter } from '@/__swaps__/screens/Swap/hooks/useSwapInputState';
import { NavigationSteps, useSwapNavigation } from '@/__swaps__/screens/Swap/hooks/useSwapNavigation';
import { useSwapNumberPad } from '@/__swaps__/screens/Swap/hooks/useSwapNumberPad';
import { useSwapTextStyles } from '@/__swaps__/screens/Swap/hooks/useSwapTextStyles';
import { SwapWarningType } from '@/__swaps__/screens/Swap/hooks/useSwapWarning';
import { navigateToSwaps } from '@/__swaps__/screens/Swap/navigateToSwaps';
import { type SwapContextValue, type SwapDisplayAsset } from '@/__swaps__/screens/Swap/providers/swap-context-contract';
import { isEvmSearchAsset, type SwapTokenListAsset } from '@/__swaps__/types/search';
import { type InputKeys } from '@/__swaps__/types/swap';
import { parseSearchAsset } from '@/__swaps__/utils/assets';
import { normalizeAssetId } from '@/entities/assetId';
import { TransactionStatus } from '@/entities/transactions/transaction';
import { type NativeCurrencyKey } from '@/features/currency/types';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { validateSwapReview } from '@/features/solana/core/swap';
import { executeMvpTrade, prepareSwapTrade } from '@/features/solana/data/mvpTrades';
import { getRelayV2Transaction } from '@/features/solana/data/pendingTransactions';
import { useSolanaSwapSelection, type SolanaSwapSelection } from '@/features/solana/data/swapSelection';
import { type PreparedSwap } from '@/features/solana/data/swapTypes';
import { truncateToDecimals } from '@/framework/core/safeMath';
import { WrappedAlert as Alert } from '@/helpers/alert';
import { convertAmountToBalanceDisplay } from '@/helpers/utilities';
import useLatestCallback from '@/hooks/useLatestCallback';
import * as i18n from '@/languages';
import { logger } from '@/logger';
import Navigation from '@/navigation/Navigation';
import { useAssetBalance, type AssetBalance } from '@/resources/assets/assetBalance';
import { userAssetsActions } from '@/state/assets/userAssets';
import { swapsStore } from '@/state/swaps/swapsStore';
import { type RelayExecutionId } from '@rainbow-me/solana-sdk';
import { type QuoteError } from '@rainbow-me/swaps';

import { getSwapAssetColors } from './getSwapAssetColors';

// SDK execution handles stay on JS; worklets only receive identity, expiry and display amounts.
type RouteQuote = { executionId: RelayExecutionId; request: number; expiresAt: number };
type SelectedAsset = SwapInputAsset & SwapDisplayAsset;
const noQuotePrice = () => {
  'worklet';
  return null;
};
const onReceived = () => undefined;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Unable to complete the swap.');

function inputAsset(asset: SwapTokenListAsset, holding: AssetBalance | undefined): SelectedAsset {
  return {
    ...getSwapAssetColors(asset),
    uniqueId: asset.uniqueId,
    chainId: asset.chainId,
    icon_url: asset.icon_url,
    decimals: asset.decimals,
    balance: holding?.balance ?? { amount: '0', display: convertAmountToBalanceDisplay('0', asset) },
    maxSwappableAmount: holding?.balance.amount ?? '0',
    nativePrice: holding?.nativePrice,
  };
}

export function useSolanaSwapController(selection: SolanaSwapSelection, currency: NativeCurrencyKey) {
  const inputSearchRef = useAnimatedRef<TextInput>();
  const outputSearchRef = useAnimatedRef<TextInput>();
  const selectedOutputChainId = useSharedValue(swapsStore.getState().selectedOutputChainId);
  const setSelectedOutputChainId = useCallback(
    (chainId: SupportedChainId) => {
      selectedOutputChainId.value = chainId;
      swapsStore.setState({ selectedOutputChainId: chainId });
    },
    [selectedOutputChainId]
  );
  useEffect(() => {
    if (selection.inputAsset) setSelectedOutputChainId(selection.inputAsset.chainId);
  }, [selection.inputAsset, setSelectedOutputChainId]);
  const [input, setInput] = useState(selection.inputAsset);
  const [output, setOutput] = useState(selection.outputAsset);
  const inputHolding = useAssetBalance(input);
  const outputHolding = useAssetBalance(output);
  const [trade, setTrade] = useState<PreparedSwap | null>(null);
  const acceptedTrade = useRef<PreparedSwap | null>(null);
  const prepared = useRef(new Map<RelayExecutionId, PreparedSwap>());
  const mounted = useRef(true);
  const request = useSharedValue(0);
  const inputProgress = useSharedValue(selection.inputAsset ? NavigationSteps.INPUT_ELEMENT_FOCUSED : NavigationSteps.TOKEN_LIST_FOCUSED);
  const outputProgress = useSharedValue(
    selection.inputAsset && !selection.outputAsset ? NavigationSteps.TOKEN_LIST_FOCUSED : NavigationSteps.INPUT_ELEMENT_FOCUSED
  );
  const configProgress = useSharedValue<number>(NavigationSteps.INPUT_ELEMENT_FOCUSED);
  const focusedInput = useSharedValue<InputKeys>('inputAmount');
  const lastTypedInput = useSharedValue<InputKeys>('inputAmount');
  const isFetching = useSharedValue(false);
  const isQuoteStale = useSharedValue(0);
  const isSwapping = useSharedValue(false);
  const sliderPressProgress = useSharedValue(SLIDER_COLLAPSED_HEIGHT / SLIDER_HEIGHT);
  const sliderXPosition = useSharedValue(0);
  const quote = useSharedValue<RouteQuote | QuoteError | null>(null);
  const internalSelectedInputAsset = useSharedValue<SelectedAsset | null>(input ? inputAsset(input, inputHolding) : null);
  const internalSelectedOutputAsset = useSharedValue<SelectedAsset | null>(output ? inputAsset(output, outputHolding) : null);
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
  const quoteAdapter: SwapQuoteAdapter<SelectedAsset, RouteQuote> = {
    enabled,
    request: useLatestCallback<SwapQuoteAdapter<SelectedAsset, RouteQuote>['request']>(async ({ inputAmount }) => {
      const source = input;
      const destination = output;
      if (!source || !destination || normalizeAssetId(source.uniqueId) === normalizeAssetId(destination.uniqueId)) return null;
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
    }),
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
  const SwapTextStyles = useSwapTextStyles({
    inputMethod: SwapInputController.inputMethod,
    inputValues: SwapInputController.inputValues,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isFetching,
    isQuoteStale,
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
    internalSelectedInputAsset.value = input ? inputAsset(input, inputHolding) : null;
    internalSelectedOutputAsset.value = output ? inputAsset(output, outputHolding) : null;
  }, [input, output, inputHolding, outputHolding, internalSelectedInputAsset, internalSelectedOutputAsset]);

  const submit = async (executionId: RelayExecutionId) => {
    const trade = acceptedTrade.current;
    if (!trade || trade.prepared.executionId !== executionId || !mounted.current) {
      isSwapping.value = false;
      return;
    }
    try {
      validateSwapReview(trade);
      await executeMvpTrade(trade);
      swapsStore.getState().addRecentSwap(trade.outputAsset);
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
  const inputActionsDisabled = useDerivedValue(() => isSwapping.value || configProgress.value === NavigationSteps.SHOW_REVIEW);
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
  const syncSearch = (next: 'input' | 'output' | null) => {
    if (next) {
      invalidate();
      quoteFetchingInterval.stop();
    } else {
      debouncedFetchQuote();
    }
  };
  useAnimatedReaction(
    () =>
      inputProgress.value > NavigationSteps.INPUT_ELEMENT_FOCUSED
        ? 'input'
        : outputProgress.value > NavigationSteps.INPUT_ELEMENT_FOCUSED
          ? 'output'
          : null,
    (next, previous) => {
      if (next !== previous) runOnJS(syncSearch)(next);
    }
  );
  const choose = (asset: SwapTokenListAsset, selectOutput: boolean) => {
    invalidate();
    let nextInput = input;
    let nextOutput = output;
    let nextAmount = String(inputValues.value.inputAmount || '0');
    if (!selectOutput) {
      if (output && normalizeAssetId(asset.uniqueId) === normalizeAssetId(output.uniqueId) && input) nextOutput = input;
      nextInput = asset;
      nextAmount = '0';
      setSelectedOutputChainId(asset.chainId);
    } else {
      if (input && normalizeAssetId(asset.uniqueId) === normalizeAssetId(input.uniqueId)) {
        nextInput = output;
        nextAmount = '0';
      }
      nextOutput = asset;
    }
    if (nextInput && nextOutput && isEvmSearchAsset(nextInput) && isEvmSearchAsset(nextOutput)) {
      navigateToSwaps({
        inputAsset: parseSearchAsset({
          searchAsset: nextInput,
          userAsset: userAssetsActions.getUserAsset(nextInput.uniqueId) ?? undefined,
          assetWithPrice: undefined,
        }),
        outputAsset: parseSearchAsset({
          searchAsset: nextOutput,
          userAsset: userAssetsActions.getUserAsset(nextOutput.uniqueId) ?? undefined,
          assetWithPrice: undefined,
        }),
        inputAmount: nextAmount,
      });
      useSolanaSwapSelection.setState({ selection: null });
      return;
    }
    setInput(nextInput);
    setOutput(nextOutput);
    if (nextAmount !== String(inputValues.value.inputAmount)) changeAmount(nextAmount);
    inputProgress.value = nextInput ? NavigationSteps.INPUT_ELEMENT_FOCUSED : NavigationSteps.TOKEN_LIST_FOCUSED;
    outputProgress.value = nextInput && !nextOutput ? NavigationSteps.TOKEN_LIST_FOCUSED : NavigationSteps.INPUT_ELEMENT_FOCUSED;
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
  const handleInputPress = () => {
    'worklet';
    if (!isSwapping.value) navigation.handleInputPress();
  };
  const handleOutputPress = () => {
    'worklet';
    if (!isSwapping.value) navigation.handleOutputPress();
  };
  const edit = () => {
    invalidate();
    debouncedFetchQuote();
  };
  const handleDismissReview = () => {
    'worklet';
    if (!isSwapping.value && configProgress.value === NavigationSteps.SHOW_REVIEW) runOnJS(edit)();
  };
  const flipAssets = () => {
    if (input) choose(input, true);
    else if (output) choose(output, false);
    if (output) setSelectedOutputChainId(output.chainId);
    debouncedFetchQuote();
  };
  const handleFlipAssets = () => {
    'worklet';
    if (!isSwapping.value && configProgress.value !== NavigationSteps.SHOW_REVIEW) runOnJS(flipAssets)();
  };
  const gasPanelHeight = useSharedValue(0);
  const reviewPanelHeight = useSharedValue(REVIEW_SHEET_HEIGHT);
  const swapWarningType = useDerivedValue(() =>
    quote.value && 'error' in quote.value ? SwapWarningType.no_quote_available : SwapWarningType.none
  );
  const AnimatedSwapStyles = useAnimatedSwapStyles({
    swapWarningType,
    reviewPanelHeight,
    configProgress,
    degenMode,
    gasPanelHeight,
    inputProgress,
    outputProgress,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isFetching,
    swapInfo,
  });
  const controller = {
    handleFlipAssets,
    inputSearchRef,
    outputSearchRef,
    selectedOutputChainId,
    setSelectedOutputChainId,
    selectListAsset: (asset: SwapTokenListAsset, output: boolean) => choose(asset, output),
    input,
    output,
    inputHolding,
    outputHolding,
    trade,
    ...display,
    locked: display.submitting,
    invalidate,
    changeAmount,
    startReview,
    submit: () => runOnUI(executeSwap)(),
    edit,
    SwapInputController,
    SwapTextStyles,
    AnimatedSwapStyles,
    SwapNavigation: { ...navigation, handleInputPress, handleOutputPress, handleDismissReview },
    inputActionsDisabled,
    configProgress,
    focusedInput,
    lastTypedInput,
    inputProgress,
    outputProgress,
    outputQuotesAreDisabled,
    numberPad,
    isFetching,
    isSwapping,
    isQuoteStale,
    sliderXPosition,
    sliderPressProgress,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    swapInfo,
  };
  return controller satisfies SwapContextValue;
}
