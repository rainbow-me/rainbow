// @refresh
import React, { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { InteractionManager, type StyleProp, type TextInput, type TextStyle } from 'react-native';

import {
  runOnJS,
  runOnUI,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  type AnimatedRef,
  type DerivedValue,
  type SharedValue,
} from 'react-native-reanimated';

import {
  INITIAL_SLIDER_POSITION,
  REVIEW_SHEET_HEIGHT,
  REVIEW_SHEET_ROW_GAP,
  REVIEW_SHEET_ROW_HEIGHT,
  REVIEW_SHEET_SPONSORED_GAS_OFFSET,
  SLIDER_COLLAPSED_HEIGHT,
  SLIDER_HEIGHT,
  SLIDER_WIDTH,
  snappySpringConfig,
} from '@/__swaps__/screens/Swap/constants';
import { useAnimatedSwapStyles } from '@/__swaps__/screens/Swap/hooks/useAnimatedSwapStyles';
import { evmQuoteAdapter } from '@/__swaps__/screens/Swap/hooks/useSwapInputsController';
import { NavigationSteps, useSwapNavigation } from '@/__swaps__/screens/Swap/hooks/useSwapNavigation';
import { useSwapSettings } from '@/__swaps__/screens/Swap/hooks/useSwapSettings';
import { useSwapTextStyles } from '@/__swaps__/screens/Swap/hooks/useSwapTextStyles';
import { SwapWarningType, useSwapWarning } from '@/__swaps__/screens/Swap/hooks/useSwapWarning';
import {
  isEvmSwapAsset,
  type ExtendedAnimatedAssetWithColors,
  type ParsedSearchAsset,
  type ParsedUserAsset,
  type SelectedSwapAsset,
} from '@/__swaps__/types/assets';
import { isEvmSearchAsset, isSolanaSearchAsset, type SwapTokenListAsset } from '@/__swaps__/types/search';
import { SwapAssetType, type InputKeys } from '@/__swaps__/types/swap';
import { parseSearchAsset } from '@/__swaps__/utils/assets';
import { getInputValuesForSliderPositionWorklet, updateInputValuesAfterFlip } from '@/__swaps__/utils/flipAssets';
import { clamp, getDefaultSlippageWorklet, getQuotePrice, parseAssetAndExtend, trimTrailingZeros } from '@/__swaps__/utils/swaps';
import { analytics } from '@/analytics';
import { getRemoteConfig } from '@/features/config/stores/remoteConfig';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSolanaBalancesAddress } from '@/features/solana/data/solanaBalancesStore';
import { getSwapAssetColors } from '@/features/solana/ui/getSwapAssetColors';
import { useSolanaSwapExecution, type SdkSwapQuote } from '@/features/solana/ui/useSolanaSwapExecution';
import {
  divWorklet,
  equalWorklet,
  greaterThanWorklet,
  lessThanOrEqualToWorklet,
  lessThanWorklet,
  maxWorklet,
  mulWorklet,
  subWorklet,
  sumWorklet,
  toFixedWorklet,
  truncateToDecimals,
} from '@/framework/core/safeMath';
import { getSizedImageUrl } from '@/handlers/imgix';
import { type useAnimatedInterval } from '@/hooks/reanimated/useAnimatedInterval';
import * as i18n from '@/languages';
import { type RapSwapActionParameters } from '@/raps/references';
import { getAssetBalance, useAssetBalance } from '@/resources/assets/assetBalance';
import { userAssetsActions } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useStoreSharedValue } from '@/state/internal/hooks/useStoreSharedValue';
import { useIsSponsoredSwap } from '@/state/swaps/sponsoredSwapStore';
import { swapsStore } from '@/state/swaps/swapsStore';
import { useWalletsStore } from '@/state/wallets/walletsStore';
import { SwapType, type CrosschainQuote, type Quote, type QuoteError } from '@rainbow-me/swaps';

import { useFlipAssets } from '../hooks/useFlipAssets';
import { useSwapExecution } from '../hooks/useSwapExecution';
import { useSwapInputState, type SwapQuoteAdapter } from '../hooks/useSwapInputState';
import { useSwapNumberPad } from '../hooks/useSwapNumberPad';
import { useSwapOutputQuotesDisabled } from '../hooks/useSwapOutputQuotesDisabled';
import { getSwapsNavigationParams } from '../navigateToSwaps';
import { executeEvmSwap } from '../utils/executeEvmSwap';
import { explainDisabledSwapOutput } from '../utils/explainDisabledSwapOutput';
import { SwapContextProvider } from './swap-context';
import { type SwapContextValue as SwapPresentationContext } from './swap-context-contract';

const swapping = i18n.t(i18n.l.swap.actions.swapping);
const holdToSwap = i18n.t(i18n.l.swap.actions.hold_to_swap);
const holdToBridge = i18n.t(i18n.l.swap.actions.hold_to_bridge);
const done = i18n.t(i18n.l.button.done);
const enterAmount = i18n.t(i18n.l.swap.actions.enter_amount);
const review = i18n.t(i18n.l.swap.actions.review);
const fetchingPrices = i18n.t(i18n.l.swap.actions.fetching_prices);
const selectToken = i18n.t(i18n.l.swap.actions.select_token);
const insufficientFunds = i18n.t(i18n.l.swap.actions.insufficient_funds);
const insufficient = i18n.t(i18n.l.swap.actions.insufficient);
const quoteError = i18n.t(i18n.l.swap.actions.quote_error);

type ConfirmButtonProps = {
  label: string;
  icon?: string;
  disabled?: boolean;
  opacity?: number;
  type: 'hold' | 'tap';
};

export interface SwapContextValue extends SwapPresentationContext {
  inputSearchRef: AnimatedRef<TextInput>;
  outputSearchRef: AnimatedRef<TextInput>;

  configProgress: SharedValue<NavigationSteps>;

  selectedOutputChainId: SharedValue<SupportedChainId>;
  setSelectedOutputChainId: (chainId: SupportedChainId) => void;

  handleProgressNavigation: ({ type }: { type: SwapAssetType }) => void;
  internalSelectedInputAsset: SharedValue<SelectedSwapAsset | null>;
  internalSelectedOutputAsset: SharedValue<SelectedSwapAsset | null>;
  setAsset: (
    selection: {
      asset: ParsedSearchAsset | SelectedSwapAsset | null;
      didWalletChange?: boolean;
      insertUserAssetBalance?: boolean;
      /** Leaves an open review showing while the new pair is quoted. */
      keepReview?: boolean;
      percentageToSell?: number;
      type: SwapAssetType;
    },
    oppositeAsset?: ParsedSearchAsset | SelectedSwapAsset | null
  ) => void;

  quote: DerivedValue<Quote | CrosschainQuote | QuoteError | null>;
  sdk: ReturnType<typeof useSolanaSwapExecution>;
  isSdkRoute: boolean;
  usesSdk: DerivedValue<boolean>;
  evmInputAsset: DerivedValue<ExtendedAnimatedAssetWithColors | null>;
  evmOutputAsset: DerivedValue<ExtendedAnimatedAssetWithColors | null>;
  executeSwap: () => void;
  quoteFetchingInterval: ReturnType<typeof useAnimatedInterval>;

  outputQuotesAreDisabled: DerivedValue<boolean>;
  swapInfo: DerivedValue<{
    areAllInputsZero: boolean;
    areBothAssetsSet: boolean;
    isBridging: boolean;
  }>;

  SwapSettings: ReturnType<typeof useSwapSettings>;
  SwapInputController: ReturnType<typeof useSwapInputState<SelectedSwapAsset, Quote | CrosschainQuote | SdkSwapQuote>>;
  AnimatedSwapStyles: ReturnType<typeof useAnimatedSwapStyles>;
  SwapNavigation: ReturnType<typeof useSwapNavigation>;
  SwapWarning: ReturnType<typeof useSwapWarning>;

  confirmButtonProps: DerivedValue<ConfirmButtonProps>;
  confirmButtonIconStyle: StyleProp<TextStyle>;

  hasEnoughFundsForGas: SharedValue<boolean | undefined>;
  gasPanelHeight: SharedValue<number>;
}

interface SwapProviderProps {
  children: ReactNode;
}

const getInitialSliderXPosition = ({
  inputAmount,
  maxSwappableAmount,
  percentageToSell = INITIAL_SLIDER_POSITION,
}: {
  inputAmount: string | number | undefined;
  maxSwappableAmount: string | undefined;
  percentageToSell: number | undefined;
}) => {
  if (inputAmount && maxSwappableAmount) {
    return clamp(+mulWorklet(divWorklet(inputAmount, maxSwappableAmount), SLIDER_WIDTH), 0, SLIDER_WIDTH);
  }
  return SLIDER_WIDTH * percentageToSell;
};

function withSwapIconUrls(asset: SelectedSwapAsset | null): SelectedSwapAsset | null {
  if (!asset) return null;
  return {
    ...asset,
    swapIconUrls: {
      16: getSizedImageUrl(asset.icon_url, 16) ?? '',
      36: getSizedImageUrl(asset.icon_url, 36) ?? '',
    },
  };
}

const SLIPPAGE_CONFIG = getRemoteConfig().default_slippage_bips_chainId;

export function useSwapController() {
  const [{ currentCurrency, initialValues, nativeChainAssets }] = useState(() => {
    const initialValues = getSwapsNavigationParams();
    return {
      currentCurrency: userAssetsStoreManager.getState().currency,
      initialValues: {
        ...initialValues,
        inputAsset: withSwapIconUrls(initialValues.inputAsset),
        outputAsset: withSwapIconUrls(initialValues.outputAsset),
      },
      nativeChainAssets: useBackendNetworksStore.getState().getChainsNativeAsset(),
    };
  });

  const inputSearchRef = useAnimatedRef<TextInput>();
  const outputSearchRef = useAnimatedRef<TextInput>();

  const isFetching = useSharedValue(false);
  const isQuoteStale = useSharedValue(0); // TODO: Convert this to a boolean
  const isSwapping = useSharedValue(false);

  const lastTypedInput = useSharedValue<InputKeys>(initialValues.lastTypedInput);
  const focusedInput = useSharedValue<InputKeys>(initialValues.focusedInput);

  const internalSelectedInputAsset = useSharedValue<SelectedSwapAsset | null>(initialValues.inputAsset);
  const internalSelectedOutputAsset = useSharedValue<SelectedSwapAsset | null>(initialValues.outputAsset);

  const sliderPressProgress = useSharedValue(SLIDER_COLLAPSED_HEIGHT / SLIDER_HEIGHT);
  const sliderXPosition = useSharedValue(
    getInitialSliderXPosition({
      inputAmount: initialValues.inputAmount,
      maxSwappableAmount: initialValues.inputAsset?.maxSwappableAmount,
      percentageToSell: initialValues.percentageToSell,
    })
  );

  const hasEnoughFundsForGas = useSharedValue<boolean | undefined>(undefined);
  const gasPanelHeight = useSharedValue(0);
  const runtimeQuote = useSharedValue<Quote | CrosschainQuote | SdkSwapQuote | QuoteError | null>(null);
  const quote = useDerivedValue(() => (runtimeQuote.value && !('executionId' in runtimeQuote.value) ? runtimeQuote.value : null));
  const usesSdk = useDerivedValue(
    () => internalSelectedInputAsset.value?.chainId === SOLANA_CHAIN_ID || internalSelectedOutputAsset.value?.chainId === SOLANA_CHAIN_ID
  );
  const evmInputAsset = useDerivedValue(() =>
    internalSelectedInputAsset.value && isEvmSwapAsset(internalSelectedInputAsset.value) ? internalSelectedInputAsset.value : null
  );
  const evmOutputAsset = useDerivedValue(() =>
    internalSelectedOutputAsset.value && isEvmSwapAsset(internalSelectedOutputAsset.value) ? internalSelectedOutputAsset.value : null
  );
  const isSdkRoute = swapsStore(state => state.inputAsset?.chainId === SOLANA_CHAIN_ID || state.outputAsset?.chainId === SOLANA_CHAIN_ID);
  const accountKey = useWalletsStore(state => `${state.selected?.id}:${state.accountAddress.toLowerCase()}`);
  const solanaAddress = useSolanaBalancesAddress();
  const selectedOutputChainId = useSharedValue<SupportedChainId>(initialValues.inputAsset?.chainId || ChainId.mainnet);
  const slippage = useSharedValue(initialValues.slippage);

  const configProgress = useSharedValue<NavigationSteps>(NavigationSteps.INPUT_ELEMENT_FOCUSED);
  const inputProgress = useSharedValue(
    initialValues.outputAsset && !initialValues.inputAsset ? NavigationSteps.TOKEN_LIST_FOCUSED : NavigationSteps.INPUT_ELEMENT_FOCUSED
  );
  const outputProgress = useSharedValue(
    initialValues.outputAsset ? NavigationSteps.INPUT_ELEMENT_FOCUSED : NavigationSteps.TOKEN_LIST_FOCUSED
  );

  const quoteEnabled = useDerivedValue(
    () =>
      !usesSdk.value ||
      (!isSwapping.value &&
        inputProgress.value === NavigationSteps.INPUT_ELEMENT_FOCUSED &&
        outputProgress.value === NavigationSteps.INPUT_ELEMENT_FOCUSED)
  );
  const sdk = useSolanaSwapExecution({
    active: isSdkRoute,
    currentCurrency,
    solanaAddress,
    isSwapping,
    onRetry: () => refreshSdkQuote(),
  });
  const { invalidate: invalidateSdkPreparation, canExecute: canExecuteSdkSwap, submit: submitSdkSwap, quoteAdapter: sdkQuoteAdapter } = sdk;
  const invalidateSdkQuote = useCallback(
    ({ keepReview = false }: { keepReview?: boolean } = {}) => {
      invalidateSdkPreparation();
      if (isSdkRoute) {
        runtimeQuote.value = null;
        isQuoteStale.value = 1;
        if (!keepReview) configProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
      }
    },
    [invalidateSdkPreparation, isSdkRoute, runtimeQuote, isQuoteStale, configProgress]
  );
  const { getPrice: getSdkQuotePrice, isCurrent: isSdkQuoteCurrent, onError: onSdkQuoteError } = sdkQuoteAdapter;
  const { onError: onEvmQuoteError } = evmQuoteAdapter;
  const quoteAdapter: SwapQuoteAdapter<SelectedSwapAsset, Quote | CrosschainQuote | SdkSwapQuote> = {
    enabled: quoteEnabled,
    request: params =>
      usesSdk.value
        ? sdkQuoteAdapter.request(params)
        : evmQuoteAdapter.request({ ...params, inputAsset: evmInputAsset, outputAsset: evmOutputAsset }),
    getPrice: (asset, _quote, side) => {
      'worklet';
      if (usesSdk.value) return getSdkQuotePrice(asset, _quote, side);
      const currentQuote = _quote.value;
      return getQuotePrice(asset, { value: currentQuote && !('executionId' in currentQuote) ? currentQuote : null }, side);
    },
    normalizeSliderAmount: (amount, asset) => {
      'worklet';
      // Trimmed so a full slider equals maxSwappableAmount, which updateMaxSwappableAmount relies on.
      return usesSdk.value ? trimTrailingZeros(truncateToDecimals(String(amount), asset.decimals)) : amount;
    },
    onApplied: data => {
      if (data && 'executionId' in data) sdkQuoteAdapter.onApplied(data);
      else evmQuoteAdapter.onApplied(data);
    },
    onDiscarded: data => {
      if (data && 'executionId' in data) sdkQuoteAdapter.onDiscarded(data);
    },
    onReceived: (data, input, output) => {
      if ((!data || !('executionId' in data)) && (!input || isEvmSwapAsset(input)) && (!output || isEvmSwapAsset(output)))
        evmQuoteAdapter.onReceived(data, input, output);
    },
    onError: (data, context) => {
      'worklet';
      if (usesSdk.value) {
        onSdkQuoteError();
      } else if (
        (!data || !('executionId' in data)) &&
        (!context.inputAsset || isEvmSwapAsset(context.inputAsset)) &&
        (!context.outputAsset || isEvmSwapAsset(context.outputAsset))
      ) {
        onEvmQuoteError(data, { ...context, inputAsset: context.inputAsset, outputAsset: context.outputAsset });
      }
    },
    isCurrent: data => {
      'worklet';
      return !data || !('request' in data) || isSdkQuoteCurrent(data);
    },
  };
  const SwapInputController = useSwapInputState({
    currentCurrency,
    focusedInput,
    initialValues,
    inputProgress,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isFetching,
    isQuoteStale,
    lastTypedInput,
    outputProgress,
    quote: runtimeQuote,
    sliderPressProgress,
    sliderXPosition,
    quoteAdapter,
  });

  const {
    debouncedFetchQuote,
    inputMethod,
    inputNativePrice,
    inputValues,
    outputNativePrice,
    percentageToSwap,
    quoteFetchingInterval,
    resetValuesToZeroWorklet,
  } = SwapInputController;

  const refreshSdkQuote = useCallback(() => {
    invalidateSdkQuote();
    debouncedFetchQuote();
  }, [invalidateSdkQuote, debouncedFetchQuote]);
  const previousIdentity = useRef({ isSdkRoute, accountKey, solanaAddress });
  useEffect(() => {
    const previous = previousIdentity.current;
    previousIdentity.current = { isSdkRoute, accountKey, solanaAddress };
    if (previous.isSdkRoute === isSdkRoute && previous.accountKey === accountKey && previous.solanaAddress === solanaAddress) return;
    if (isSdkRoute) refreshSdkQuote();
    else invalidateSdkQuote();
  }, [isSdkRoute, accountKey, solanaAddress, invalidateSdkQuote, refreshSdkQuote]);

  const sdkQuoteExpiresAt = sdk.trade?.prepared.review.expiresAt;
  useEffect(() => {
    if (sdkQuoteExpiresAt === undefined) return;
    const timer = setTimeout(
      () => {
        if (!isSwapping.value) refreshSdkQuote();
      },
      Math.max(0, Number(sdkQuoteExpiresAt) * 1000 - Date.now())
    );
    return () => clearTimeout(timer);
  }, [sdkQuoteExpiresAt, refreshSdkQuote, isSwapping]);

  // Close the review when a refreshed quote changes who pays for gas, so the user reviews the new cost before confirming.
  const sdkReview = sdk.trade?.prepared.review;
  // Partial and no sponsorship count as the same payer: either way, gas comes out of the quote.
  const sdkGasPayer = sdkReview && (sdkReview.gasless ? `relay:${sdkReview.sponsorship === 'full'}` : 'wallet');
  const lastSdkGasPayer = useRef(sdkGasPayer);
  useEffect(() => {
    if (!sdkGasPayer) return;
    const didPayerChange = !!lastSdkGasPayer.current && lastSdkGasPayer.current !== sdkGasPayer;
    lastSdkGasPayer.current = sdkGasPayer;
    if (didPayerChange && configProgress.value === NavigationSteps.SHOW_REVIEW && !isSwapping.value) refreshSdkQuote();
  }, [sdkGasPayer, configProgress, isSwapping, refreshSdkQuote]);

  const SwapSettings = useSwapSettings({
    debouncedFetchQuote,
    slippage,
  });

  const degenMode = useDerivedValue(() => !usesSdk.value && SwapSettings.degenMode.value);

  const performEvmSwap = (request: Pick<Parameters<typeof executeEvmSwap>[0], 'type' | 'parameters'>) =>
    executeEvmSwap({ ...request, isSwapping, quoteFetchingInterval, goBackOnSwapSubmit: initialValues.goBackOnSwapSubmit });

  const executeSwap = useSwapExecution({
    configProgress,
    degenMode,
    isSwapping,
    quoteFetchingInterval,
    canExecute: () => {
      'worklet';
      if (usesSdk.value) return !isQuoteStale.value && canExecuteSdkSwap(runtimeQuote.value);
      return !!(evmInputAsset.value && evmOutputAsset.value && quote.value && !('error' in quote.value));
    },
    submit: () => {
      'worklet';

      if (usesSdk.value) {
        const prepared = runtimeQuote.value;
        if (prepared && 'executionId' in prepared) runOnJS(submitSdkSwap)(prepared.executionId);
        return;
      }
      const inputAsset = evmInputAsset.value;
      const outputAsset = evmOutputAsset.value;
      const quoteData = quote.value;

      if (!inputAsset || !outputAsset || !quoteData || 'error' in quoteData) {
        return;
      }

      const type = inputAsset.chainId !== outputAsset.chainId ? 'crosschainSwap' : 'swap';
      const isNativeWrapOrUnwrap = quoteData.swapType === SwapType.wrap || quoteData.swapType === SwapType.unwrap;

      const parameters: Omit<RapSwapActionParameters<typeof type>, 'gasParams' | 'gasFeeParamsBySpeed' | 'selectedGasFee'> = {
        sellAmount: quoteData.sellAmount?.toString(),
        buyAmount: quoteData.buyAmount?.toString(),
        chainId: inputAsset.chainId,
        assetToSell: inputAsset,
        assetToBuy: outputAsset,
        quote: {
          ...quoteData,
          buyAmountDisplay: isNativeWrapOrUnwrap ? quoteData.buyAmount : quoteData.buyAmountDisplay,
          sellAmountDisplay: isNativeWrapOrUnwrap ? quoteData.sellAmount : quoteData.sellAmountDisplay,
          feeInEth: isNativeWrapOrUnwrap ? '0' : quoteData.feeInEth,
        },
      };

      runOnJS(performEvmSwap)({ type, parameters });
    },
  });

  const swapInfo = useDerivedValue(() => {
    const areAllInputsZero =
      equalWorklet(inputValues.value.inputAmount, '0') &&
      equalWorklet(inputValues.value.inputNativeValue, '0') &&
      equalWorklet(inputValues.value.outputAmount, '0') &&
      equalWorklet(inputValues.value.outputNativeValue, '0');

    const areBothAssetsSet = !!internalSelectedInputAsset.value && !!internalSelectedOutputAsset.value;
    const isBridging =
      !!internalSelectedInputAsset.value?.networks &&
      !!internalSelectedOutputAsset.value?.chainId &&
      internalSelectedInputAsset.value.networks[internalSelectedOutputAsset.value.chainId]?.address ===
        internalSelectedOutputAsset.value.address;

    return {
      areAllInputsZero,
      areBothAssetsSet,
      isBridging,
    };
  });

  const SwapTextStyles = useSwapTextStyles({
    inputMethod,
    inputValues,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isFetching,
    isQuoteStale,
  });

  const SwapNavigation = useSwapNavigation({
    configProgress,
    executeSwap,
    inputProgress,
    isDegenMode: degenMode,
    isSwapping,
    outputProgress,
    quoteFetchingInterval,
    selectedInputAsset: internalSelectedInputAsset,
    selectedOutputAsset: internalSelectedOutputAsset,
    swapInfo,
  });

  const SwapWarning = useSwapWarning({
    inputAsset: internalSelectedInputAsset,
    inputNativePrice,
    inputValues,
    isFetching,
    isQuoteStale,
    outputAsset: internalSelectedOutputAsset,
    outputNativePrice,
    quote,
    swapInfo,
  });

  const { swapWarning } = SwapWarning;
  const syncSdkNavigation = (searching: boolean) => {
    if (searching) {
      invalidateSdkQuote();
      quoteFetchingInterval.stop();
    } else refreshSdkQuote();
  };
  useAnimatedReaction(
    () => ({
      searching:
        inputProgress.value > NavigationSteps.INPUT_ELEMENT_FOCUSED || outputProgress.value > NavigationSteps.INPUT_ELEMENT_FOCUSED,
      progress: configProgress.value,
    }),
    (current, previous) => {
      if (!usesSdk.value || isSwapping.value || !previous) return;
      if (
        current.searching !== previous.searching ||
        (previous.progress === NavigationSteps.SHOW_REVIEW && current.progress !== NavigationSteps.SHOW_REVIEW)
      ) {
        runOnJS(syncSdkNavigation)(current.searching);
      }
    }
  );

  const selectedInput = swapsStore(state => state.inputAsset);
  const selectedOutput = swapsStore(state => state.outputAsset);
  const inputHolding = useAssetBalance(isSdkRoute ? selectedInput : null);
  const outputHolding = useAssetBalance(isSdkRoute ? selectedOutput : null);
  useEffect(() => {
    if (!isSdkRoute) return;
    runOnUI(() => {
      for (const [selected, expectedAsset, holding] of [
        [internalSelectedInputAsset, selectedInput, inputHolding],
        [internalSelectedOutputAsset, selectedOutput, outputHolding],
      ] as const) {
        const asset = selected.value;
        if (!asset || asset.uniqueId !== expectedAsset?.uniqueId) continue;
        selected.value = {
          ...asset,
          balance: holding?.balance ?? { amount: '0', display: `0 ${asset.symbol}` },
          maxSwappableAmount: holding?.balance.amount ?? '0',
          nativePrice: holding?.nativePrice,
        };
      }
    })();
  }, [isSdkRoute, selectedInput, selectedOutput, inputHolding, outputHolding, internalSelectedInputAsset, internalSelectedOutputAsset]);

  // Hold back gas from Max when the wallet pays the network fee in the token being sold. As in SyncSwapStateAndSharedValues, the
  // reserve is 1.5x the fee and only moves when the fee leaves 0.5x-1.5x, so refreshed quotes don't keep changing the amount.
  // Solana account rent and minimum balance are exact, so they only need to grow when a route opens more accounts.
  const { updateMaxSwappableAmount } = SwapInputController;
  const sdkGasReserve = useSharedValue<{ assetId: string; gas: string; account: string } | null>(null);
  useEffect(() => {
    sdkGasReserve.value = null;
  }, [accountKey, solanaAddress, sdkGasReserve]);
  useAnimatedReaction(
    () => ({
      asset: usesSdk.value ? internalSelectedInputAsset.value : null,
      quote: runtimeQuote.value && 'executionId' in runtimeQuote.value ? runtimeQuote.value : undefined,
    }),
    ({ asset, quote }) => {
      if (!asset) return;
      const previous = sdkGasReserve.value?.assetId === asset.uniqueId ? sdkGasReserve.value : undefined;
      let gas = previous?.gas ?? '0';
      let account = previous?.account ?? '0';
      if (quote) {
        const { inputGasFee, inputAccountReserve } = quote;
        if (equalWorklet(inputGasFee, '0')) gas = '0';
        else if (greaterThanWorklet(inputGasFee, gas) || lessThanWorklet(mulWorklet(inputGasFee, 3), gas))
          gas = toFixedWorklet(mulWorklet(inputGasFee, 1.5), asset.decimals);
        account = equalWorklet(inputGasFee, '0') ? '0' : String(maxWorklet(inputAccountReserve, account));
        sdkGasReserve.value = { assetId: asset.uniqueId, gas, account };
      }
      if (equalWorklet(gas, '0') && equalWorklet(asset.maxSwappableAmount, asset.balance.amount)) return;

      const max = String(maxWorklet(subWorklet(asset.balance.amount, sumWorklet(gas, account)), '0'));
      if (!equalWorklet(max, asset.maxSwappableAmount)) updateMaxSwappableAmount(max);
    },
    []
  );

  const swapWarningType = useDerivedValue(() => SwapWarning.swapWarning.value.type);
  const isSponsoredSwap = useStoreSharedValue(useIsSponsoredSwap, s => s);
  const reviewPanelHeight = useDerivedValue(() =>
    usesSdk.value
      ? REVIEW_SHEET_HEIGHT
      : REVIEW_SHEET_HEIGHT -
        REVIEW_SHEET_ROW_HEIGHT -
        REVIEW_SHEET_ROW_GAP -
        (isSponsoredSwap.value ? REVIEW_SHEET_SPONSORED_GAS_OFFSET : 0)
  );
  const AnimatedSwapStyles = useAnimatedSwapStyles({
    swapWarningType,
    reviewPanelHeight,
    configProgress,
    degenMode,
    gasPanelHeight,
    inputProgress,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isFetching,
    outputProgress,
    swapInfo,
  });

  const outputQuotesAreDisabled = useSwapOutputQuotesDisabled({
    inputAsset: internalSelectedInputAsset,
    outputAsset: internalSelectedOutputAsset,
  });

  const handleProgressNavigation = useCallback(
    ({ type }: { type: SwapAssetType }) => {
      'worklet';
      const inputAsset = internalSelectedInputAsset.value;
      const outputAsset = internalSelectedOutputAsset.value;

      switch (type) {
        case SwapAssetType.inputAsset:
          // if there is already an output asset selected, just close both lists
          if (outputAsset) {
            inputProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
            outputProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
          } else {
            inputProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
            outputProgress.value = NavigationSteps.TOKEN_LIST_FOCUSED;
            SwapNavigation.handleDismissSettings({ skipAssetChecks: true });
          }
          break;
        case SwapAssetType.outputAsset:
          // if there is already an input asset selected, just close both lists
          if (inputAsset) {
            inputProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
            outputProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
          } else {
            inputProgress.value = NavigationSteps.TOKEN_LIST_FOCUSED;
            outputProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
            SwapNavigation.handleDismissSettings({ skipAssetChecks: true });
          }
          break;
      }
    },
    [SwapNavigation, internalSelectedInputAsset, internalSelectedOutputAsset, inputProgress, outputProgress]
  );

  const setSelectedOutputChainId = (chainId: SupportedChainId) => {
    const updateChainId = (chainId: SupportedChainId) => {
      'worklet';
      selectedOutputChainId.value = chainId;
    };

    runOnUI(updateChainId)(chainId);
    swapsStore.setState({ selectedOutputChainId: chainId });
  };

  const updateAssetValue = useCallback(
    ({ type, asset }: { type: SwapAssetType; asset: SelectedSwapAsset | null }) => {
      'worklet';

      switch (type) {
        case SwapAssetType.inputAsset:
          internalSelectedInputAsset.value = asset;
          break;
        case SwapAssetType.outputAsset:
          internalSelectedOutputAsset.value = asset;
          break;
      }
    },
    [internalSelectedInputAsset, internalSelectedOutputAsset]
  );

  const updateInputValues = useCallback(
    ({
      didFlipAssets,
      didInputAssetChange,
      didOutputAssetChange,
      percentageToSell,
    }: {
      didFlipAssets: boolean;
      didInputAssetChange: boolean;
      didOutputAssetChange: boolean;
      percentageToSell?: number;
    }) => {
      'worklet';
      if (percentageToSell === undefined && (didFlipAssets || (!didInputAssetChange && !didOutputAssetChange))) return;

      inputMethod.value = 'inputAmount';
      lastTypedInput.value = 'inputAmount';

      const balance = internalSelectedInputAsset.value?.maxSwappableAmount;

      // Handle the case where there is no input balance
      if (!balance || equalWorklet(balance, 0)) {
        resetValuesToZeroWorklet({ updateSlider: true });
        return;
      }

      const shouldResetSlider = didInputAssetChange || percentageToSell !== undefined;
      const resetPercentage = percentageToSell ?? INITIAL_SLIDER_POSITION;

      if (shouldResetSlider) {
        sliderXPosition.value = withSpring(SLIDER_WIDTH * resetPercentage, snappySpringConfig);
      }

      const { inputAmount, inputNativeValue } = getInputValuesForSliderPositionWorklet({
        inputNativePrice: inputNativePrice.value,
        percentageToSwap: shouldResetSlider ? resetPercentage : percentageToSwap.value,
        selectedInputAsset: internalSelectedInputAsset.value,
        sliderXPosition: shouldResetSlider ? SLIDER_WIDTH * resetPercentage : sliderXPosition.value,
      });

      const normalizedAmount =
        usesSdk.value && internalSelectedInputAsset.value
          ? trimTrailingZeros(truncateToDecimals(String(inputAmount), internalSelectedInputAsset.value.decimals))
          : inputAmount;
      inputValues.modify(values => ({
        ...values,
        inputAmount: normalizedAmount,
        inputNativeValue: usesSdk.value ? mulWorklet(normalizedAmount, inputNativePrice.value) : inputNativeValue,
      }));
    },
    [
      usesSdk,
      inputMethod,
      inputNativePrice,
      internalSelectedInputAsset,
      inputValues,
      lastTypedInput,
      percentageToSwap,
      resetValuesToZeroWorklet,
      sliderXPosition,
    ]
  );

  const chainSetTimeoutId = useRef<NodeJS.Timeout | null>(null);

  const setAsset = useCallback<SwapContextValue['setAsset']>(
    ({ asset, didWalletChange = false, insertUserAssetBalance = false, keepReview = false, percentageToSell, type }, oppositeAsset) => {
      if (isSwapping.value) return;
      const extendedAsset = withSwapIconUrls(extendSelectedAsset(asset, insertUserAssetBalance || didWalletChange));
      invalidateSdkQuote({ keepReview });
      const isSettingInputAsset = type === SwapAssetType.inputAsset;
      const isSettingBothAssets = oppositeAsset !== undefined;
      const extendedOppositeAsset = oppositeAsset === undefined ? undefined : withSwapIconUrls(extendSelectedAsset(oppositeAsset, true));

      const inputAssetToSet = isSettingInputAsset ? extendedAsset : extendedOppositeAsset;

      let otherAssetBalance: ParsedUserAsset['balance'] | undefined = undefined;
      let otherAssetUniqueId: ParsedUserAsset['uniqueId'] | undefined = undefined;

      if (didWalletChange && !isSettingBothAssets) {
        const oppositeAssetBalance = getOppositeAssetBalance(extendedAsset, type);
        otherAssetBalance = oppositeAssetBalance.otherAssetBalance;
        otherAssetUniqueId = oppositeAssetBalance.otherAssetUniqueId;
      }

      runOnUI(() => {
        const previousUsesSdk = usesSdk.value;
        const otherSelectedAsset = (isSettingInputAsset ? internalSelectedOutputAsset : internalSelectedInputAsset).value;
        const didSelectedAssetChange =
          didWalletChange ||
          (isSettingInputAsset
            ? internalSelectedInputAsset.value?.uniqueId !== extendedAsset?.uniqueId
            : internalSelectedOutputAsset.value?.uniqueId !== extendedAsset?.uniqueId);

        const didOppositeAssetChange =
          extendedOppositeAsset !== undefined && (didWalletChange || otherSelectedAsset?.uniqueId !== extendedOppositeAsset?.uniqueId);

        const didInputAssetChange = isSettingInputAsset ? didSelectedAssetChange : didOppositeAssetChange;
        const didOutputAssetChange = isSettingInputAsset ? didOppositeAssetChange : didSelectedAssetChange;
        const [currentInputChainId, previousInputChainId] = didInputAssetChange
          ? [inputAssetToSet?.chainId, internalSelectedInputAsset.value?.chainId]
          : [];

        let flippedAssetOrNull: SelectedSwapAsset | null = null;
        let didFlipAssets = false;

        if (didOppositeAssetChange) {
          updateAssetValue({
            asset: extendedOppositeAsset,
            type: isSettingInputAsset ? SwapAssetType.outputAsset : SwapAssetType.inputAsset,
          });
        }

        if (didSelectedAssetChange) {
          didFlipAssets = !isSettingBothAssets && !!(otherSelectedAsset && otherSelectedAsset.uniqueId === extendedAsset?.uniqueId);

          if (didFlipAssets) {
            const inputPrice = outputNativePrice.value;
            const outputPrice = inputNativePrice.value;

            flippedAssetOrNull = (isSettingInputAsset ? internalSelectedInputAsset : internalSelectedOutputAsset).value;

            if (otherAssetBalance && flippedAssetOrNull && otherAssetUniqueId === flippedAssetOrNull.uniqueId) {
              flippedAssetOrNull = {
                ...flippedAssetOrNull,
                balance: otherAssetBalance,
                maxSwappableAmount: trimTrailingZeros(otherAssetBalance.amount),
              };
            }

            updateAssetValue({
              asset: flippedAssetOrNull,
              type: isSettingInputAsset ? SwapAssetType.outputAsset : SwapAssetType.inputAsset,
            });

            updateAssetValue({ asset: extendedAsset, type });

            updateInputValuesAfterFlip({
              areAllInputsZero: swapInfo.value.areAllInputsZero,
              currency: currentCurrency,
              inputMethod,
              inputNativePrice: inputPrice,
              inputValues,
              internalSelectedInputAsset,
              internalSelectedOutputAsset,
              lastTypedInput: lastTypedInput.value,
              outputNativePrice: outputPrice,
              resetValuesToZeroWorklet,
              sliderXPosition,
            });
          } else {
            updateAssetValue({ type, asset: extendedAsset });

            if (otherAssetBalance && otherSelectedAsset) {
              const assetToUpdate = isSettingInputAsset ? internalSelectedOutputAsset : internalSelectedInputAsset;
              assetToUpdate.modify(asset =>
                !asset || otherAssetUniqueId !== otherSelectedAsset.uniqueId
                  ? asset
                  : { ...asset, balance: otherAssetBalance, maxSwappableAmount: trimTrailingZeros(otherAssetBalance.amount) }
              );
            }
          }
        }

        if (!didInputAssetChange && !didOutputAssetChange && !swapInfo.value.areAllInputsZero && swapInfo.value.areBothAssetsSet) {
          quoteFetchingInterval.start();
        }

        let newSlippage: string | undefined;
        if (
          didInputAssetChange &&
          currentInputChainId !== SOLANA_CHAIN_ID &&
          previousInputChainId !== SOLANA_CHAIN_ID &&
          currentInputChainId !== previousInputChainId
        ) {
          const previousDefaultSlippage = getDefaultSlippageWorklet(previousInputChainId || ChainId.mainnet, SLIPPAGE_CONFIG);

          // If the user has not overridden the default slippage, update it
          if (slippage.value === previousDefaultSlippage) {
            newSlippage = getDefaultSlippageWorklet(currentInputChainId || ChainId.mainnet, SLIPPAGE_CONFIG);
            slippage.value = newSlippage;
          }
        }

        if (didFlipAssets && usesSdk.value && internalSelectedInputAsset.value) {
          const inputAmount = truncateToDecimals(String(inputValues.value.inputAmount), internalSelectedInputAsset.value.decimals);
          inputValues.modify(values => ({ ...values, inputAmount, inputNativeValue: mulWorklet(inputAmount, inputNativePrice.value) }));
          lastTypedInput.value = 'inputAmount';
        }
        updateInputValues({ didFlipAssets, didInputAssetChange, didOutputAssetChange, percentageToSell });

        if (previousUsesSdk !== usesSdk.value) {
          runtimeQuote.value = null;
          hasEnoughFundsForGas.value = undefined;
        }
        const swapsStoreUpdate = {
          asset: extendedAsset,
          didFlipAssets,
          didOppositeAssetChange,
          didSelectedAssetChange,
          insertUserAssetBalance: !isSettingInputAsset,
          flippedAssetOrNull,
          newSlippage,
          otherSelectedAsset: extendedOppositeAsset === undefined ? otherSelectedAsset : extendedOppositeAsset,
          type,
        };

        runOnJS(setStoreAssets)(swapsStoreUpdate);
      })();

      if (chainSetTimeoutId.current) {
        clearTimeout(chainSetTimeoutId.current);
      }

      if (isSettingInputAsset || isSettingBothAssets) {
        // This causes a heavy re-render in the output token list, so we delay updating the selected output chain until
        // the animation is most likely complete.
        chainSetTimeoutId.current = setTimeout(() => {
          InteractionManager.runAfterInteractions(() => {
            const chainIdToSet = inputAssetToSet?.chainId ?? ChainId.mainnet;
            const shouldUpdateSelectedOutputChainId = swapsStore.getState().selectedOutputChainId !== chainIdToSet;
            if (shouldUpdateSelectedOutputChainId) swapsStore.setState({ selectedOutputChainId: chainIdToSet });

            runOnUI(() => {
              if (selectedOutputChainId.value !== chainIdToSet) {
                selectedOutputChainId.value = chainIdToSet;
              }
            })();
          });
        }, 750);
      }

      runOnUI(handleProgressNavigation)({ type });
    },
    [
      invalidateSdkQuote,
      runtimeQuote,
      hasEnoughFundsForGas,
      isSwapping,
      currentCurrency,
      handleProgressNavigation,
      usesSdk,
      inputMethod,
      inputNativePrice,
      inputValues,
      internalSelectedInputAsset,
      internalSelectedOutputAsset,
      lastTypedInput,
      outputNativePrice,
      quoteFetchingInterval,
      resetValuesToZeroWorklet,
      selectedOutputChainId,
      sliderXPosition,
      slippage,
      swapInfo,
      updateAssetValue,
      updateInputValues,
    ]
  );

  useEffect(() => {
    return () => {
      if (chainSetTimeoutId.current) {
        // Clear the timeout on unmount
        clearTimeout(chainSetTimeoutId.current);
      }
    };
  }, []);

  useEffect(() => {
    if (solanaAddress || !isSdkRoute) return;
    const { inputAsset, outputAsset } = swapsStore.getState();
    setAsset(
      { asset: inputAsset && isEvmSwapAsset(inputAsset) ? inputAsset : null, type: SwapAssetType.inputAsset },
      outputAsset && isEvmSwapAsset(outputAsset) ? outputAsset : null
    );
  }, [solanaAddress, isSdkRoute, setAsset]);

  // Stop auto-fetching if there is a quote error or no input asset balance
  useAnimatedReaction(
    () =>
      (!usesSdk.value &&
        (swapWarning.value.type === SwapWarningType.no_quote_available || swapWarning.value.type === SwapWarningType.no_route_found)) ||
      !swapInfo.value.areBothAssetsSet ||
      swapInfo.value.areAllInputsZero,
    (shouldStop, previous) => {
      if (shouldStop && !previous) {
        quoteFetchingInterval.stop();
      }
    },
    []
  );

  const confirmButtonProps = useDerivedValue<ConfirmButtonProps>(() => {
    if (isSwapping.value) {
      return { label: swapping, disabled: true, type: 'hold' };
    }

    if (configProgress.value === NavigationSteps.SHOW_GAS) {
      return { label: done, disabled: false, type: 'tap' };
    }

    if (configProgress.value === NavigationSteps.SHOW_SETTINGS) {
      return { label: done, disabled: false, type: 'tap' };
    }

    const hasSelectedAssets = internalSelectedInputAsset.value && internalSelectedOutputAsset.value;
    if (!hasSelectedAssets) {
      return { label: selectToken, disabled: true, type: 'hold' };
    }

    const sellAsset = internalSelectedInputAsset.value;
    const enoughFundsForSwap =
      sellAsset &&
      !equalWorklet(sellAsset.maxSwappableAmount, '0') &&
      lessThanOrEqualToWorklet(inputValues.value.inputAmount, sellAsset.maxSwappableAmount);

    if (!enoughFundsForSwap && (usesSdk.value || hasEnoughFundsForGas.value !== undefined)) {
      return { label: insufficientFunds, disabled: true, type: 'hold' };
    }

    const isInputZero = equalWorklet(inputValues.value.inputAmount, 0);
    const isOutputZero = equalWorklet(inputValues.value.outputAmount, 0);
    const currentInputMethod = inputMethod.value;

    const userHasNotEnteredAmount = currentInputMethod !== 'slider' && isInputZero && isOutputZero;
    const userHasNotMovedSlider = currentInputMethod === 'slider' && percentageToSwap.value === 0;

    if (userHasNotEnteredAmount || userHasNotMovedSlider) {
      return { label: enterAmount, disabled: true, opacity: 1, type: 'hold' };
    }

    const holdLabel = swapInfo.value.isBridging ? holdToBridge : holdToSwap;
    const reviewLabel = degenMode.value ? holdLabel : review;

    const currentQuote = usesSdk.value ? runtimeQuote.value : quote.value;
    const isQuoteError = currentQuote && 'error' in currentQuote;
    const isLoadingGas = !isQuoteError && (usesSdk.value ? !currentQuote : hasEnoughFundsForGas.value === undefined);
    const isReviewSheetOpen = configProgress.value === NavigationSteps.SHOW_REVIEW || degenMode.value;

    const isStale =
      !!isQuoteStale.value && (currentInputMethod !== 'slider' || sliderPressProgress.value === SLIDER_COLLAPSED_HEIGHT / SLIDER_HEIGHT);

    if ((isFetching.value || isLoadingGas || isStale) && !isQuoteError) {
      const disabled = (isReviewSheetOpen && (isFetching.value || isLoadingGas || isStale)) || !currentQuote;
      const buttonType = isReviewSheetOpen ? 'hold' : 'tap';
      return { label: fetchingPrices, disabled, type: buttonType };
    }

    const quoteUnavailable = [
      SwapWarningType.no_quote_available,
      SwapWarningType.no_route_found,
      SwapWarningType.insufficient_liquidity,
    ].includes(swapWarning.value.type);

    if (quoteUnavailable || isQuoteError) {
      const icon = isReviewSheetOpen ? undefined : '􀕹';
      return { icon, label: isReviewSheetOpen ? quoteError : reviewLabel, disabled: true, type: 'hold' };
    }

    const canPayForGas =
      currentQuote && 'executionId' in currentQuote ? currentQuote.hasEnoughFundsForGas : hasEnoughFundsForGas.value !== false;
    if (!canPayForGas) {
      const nativeCurrency = nativeChainAssets[sellAsset?.chainId || ChainId.mainnet];
      return {
        label: `${insufficient} ${nativeCurrency.symbol}`,
        disabled: true,
        type: 'hold',
      };
    }

    if (isReviewSheetOpen) {
      const isDraggingSlider = !!isQuoteStale.value && sliderPressProgress.value !== SLIDER_COLLAPSED_HEIGHT / SLIDER_HEIGHT;
      return { icon: '􀎽', label: holdLabel, disabled: isDraggingSlider, type: 'hold' };
    }

    return { icon: '􀕹', label: reviewLabel, disabled: false, type: 'tap' };
  });

  const confirmButtonIconStyle = useAnimatedStyle(() => {
    const shouldHide = !confirmButtonProps.value.icon;
    return {
      display: shouldHide ? 'none' : 'flex',
    };
  });

  const numberPad = useSwapNumberPad({
    nativeCurrency: currentCurrency,
    SwapInputController,
    configProgress,
    focusedInput,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isQuoteStale,
    outputQuotesAreDisabled,
  });
  const selectListAsset = useCallback(
    (token: SwapTokenListAsset, output: boolean) => {
      runOnUI(() => {
        const opposite = output ? internalSelectedInputAsset.value : internalSelectedOutputAsset.value;
        const selected = output ? internalSelectedOutputAsset.value : internalSelectedInputAsset.value;
        if (opposite && (!output || !equalWorklet(opposite.maxSwappableAmount, '0')) && token.uniqueId !== selected?.uniqueId) {
          isQuoteStale.value = 1;
          isFetching.value = true;
        }
      })();
      if (!isEvmSearchAsset(token)) {
        if (!solanaAddress) return;
        setAsset({ asset: extendSelectedAsset(token), type: output ? SwapAssetType.outputAsset : SwapAssetType.inputAsset });
        return;
      }
      const userAsset = userAssetsActions.getUserAsset(token.uniqueId);
      const asset =
        !output && userAsset
          ? userAsset
          : parseSearchAsset({ searchAsset: token, userAsset: userAsset ?? undefined, assetWithPrice: undefined });
      setAsset({
        asset,
        type: output ? SwapAssetType.outputAsset : SwapAssetType.inputAsset,
        ...(output ? { insertUserAssetBalance: false } : {}),
      });
    },
    [internalSelectedInputAsset, internalSelectedOutputAsset, solanaAddress, isQuoteStale, isFetching, setAsset]
  );

  const handleFlipAssets = useFlipAssets({
    SwapInputController,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isQuoteStale,
    selectedOutputChainId,
    isSwapping,
    setAsset,
  });

  const value = {
    handleFlipAssets,
    selectListAsset,
    sdk,
    isSdkRoute,
    usesSdk,
    evmInputAsset,
    evmOutputAsset,

    isFetching,
    isSwapping,
    isQuoteStale,

    inputSearchRef,
    outputSearchRef,

    inputProgress,
    outputProgress,
    configProgress,

    sliderXPosition,
    sliderPressProgress,

    lastTypedInput,
    focusedInput,

    selectedOutputChainId,
    setSelectedOutputChainId,

    handleProgressNavigation,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    setAsset,

    quote,
    outputQuotesAreDisabled,
    swapInfo,
    executeSwap,
    quoteFetchingInterval: quoteFetchingInterval,

    SwapSettings: { ...SwapSettings, degenMode },
    SwapInputController,
    AnimatedSwapStyles,
    SwapTextStyles,
    SwapNavigation,
    SwapWarning,

    confirmButtonProps,
    confirmButtonIconStyle,

    hasEnoughFundsForGas,
    gasPanelHeight,
    inputActionsDisabled: isSwapping,
    numberPad,
    onOutputInputDisabled: explainDisabledSwapOutput,
  } satisfies SwapContextValue;
  return value;
}

export function SwapProvider({ children }: SwapProviderProps) {
  const value = useSwapController();
  return <SwapContextProvider value={value}>{children}</SwapContextProvider>;
}

function getOppositeAssetBalance(
  extendedAsset: SelectedSwapAsset | null,
  type: SwapAssetType
): {
  otherAssetBalance: SelectedSwapAsset['balance'] | undefined;
  otherAssetUniqueId: SelectedSwapAsset['uniqueId'] | undefined;
} {
  const isSettingInputAsset = type === SwapAssetType.inputAsset;
  const { inputAsset, outputAsset } = swapsStore.getState();

  let otherAssetBalance: SelectedSwapAsset['balance'] | undefined = undefined;
  let otherAssetUniqueId = isSettingInputAsset ? outputAsset?.uniqueId : inputAsset?.uniqueId;

  const isFlipping = otherAssetUniqueId === extendedAsset?.uniqueId;
  if (isFlipping) otherAssetUniqueId = (isSettingInputAsset ? inputAsset : outputAsset)?.uniqueId;

  const { balance: updatedAssetBalance, symbol: otherAssetSymbol } =
    (otherAssetUniqueId && getAssetBalance({ uniqueId: otherAssetUniqueId })) || {};

  if (updatedAssetBalance) otherAssetBalance = updatedAssetBalance;
  else otherAssetBalance = { amount: '0', display: `0 ${otherAssetSymbol}` };

  return { otherAssetBalance, otherAssetUniqueId };
}

function setStoreAssets({
  asset,
  didFlipAssets,
  didOppositeAssetChange,
  didSelectedAssetChange,
  insertUserAssetBalance,
  flippedAssetOrNull,
  newSlippage,
  otherSelectedAsset,
  type,
}: {
  asset: SelectedSwapAsset | null;
  didFlipAssets: boolean;
  didOppositeAssetChange: boolean;
  didSelectedAssetChange: boolean;
  insertUserAssetBalance: boolean;
  flippedAssetOrNull: SelectedSwapAsset | null;
  newSlippage: string | undefined;
  otherSelectedAsset: SelectedSwapAsset | null;
  type: SwapAssetType;
}) {
  if (didSelectedAssetChange || didOppositeAssetChange) {
    const assetToSet =
      didSelectedAssetChange && asset && insertUserAssetBalance
        ? { ...asset, balance: getAssetBalance({ uniqueId: asset.uniqueId })?.balance || asset.balance }
        : asset;
    const updates = didFlipAssets
      ? {
          [type === SwapAssetType.inputAsset ? SwapAssetType.outputAsset : SwapAssetType.inputAsset]: flippedAssetOrNull,
          [type]: otherSelectedAsset,
        }
      : {
          ...(didSelectedAssetChange && { [type]: assetToSet }),
          ...(didOppositeAssetChange && {
            [type === SwapAssetType.inputAsset ? SwapAssetType.outputAsset : SwapAssetType.inputAsset]: otherSelectedAsset,
          }),
        };
    swapsStore.setState(state => {
      const input = 'inputAsset' in updates ? updates.inputAsset : state.inputAsset;
      const output = 'outputAsset' in updates ? updates.outputAsset : state.outputAsset;
      const wasSdk = state.inputAsset?.chainId === SOLANA_CHAIN_ID || state.outputAsset?.chainId === SOLANA_CHAIN_ID;
      const isSdk = input?.chainId === SOLANA_CHAIN_ID || output?.chainId === SOLANA_CHAIN_ID;
      return { ...updates, ...(newSlippage && { slippage: newSlippage }), ...(wasSdk !== isSdk && { quote: null, rewardsEstimate: null }) };
    });
  }

  analytics.track(analytics.event.swapsSelectedAsset, {
    asset,
    otherAsset: otherSelectedAsset,
    type,
  });
}

function extendSelectedAsset(
  asset: ParsedSearchAsset | SwapTokenListAsset | SelectedSwapAsset | null,
  insertUserAssetBalance = false
): SelectedSwapAsset | null {
  if (!asset) return null;
  if (isEvmSearchAsset(asset)) {
    const parsed =
      'balance' in asset
        ? asset
        : parseSearchAsset({ searchAsset: asset, userAsset: userAssetsActions.getUserAsset(asset.uniqueId) ?? undefined });
    return parseAssetAndExtend({ asset: parsed, insertUserAssetBalance });
  }
  if (!isSolanaSearchAsset(asset)) return null;
  const holding = getAssetBalance(asset);
  return {
    ...asset,
    ...getSwapAssetColors(asset),
    balance: holding?.balance ?? { amount: '0', display: `0 ${asset.symbol}` },
    maxSwappableAmount: holding?.balance.amount ?? '0',
    nativePrice: holding?.nativePrice,
  };
}
