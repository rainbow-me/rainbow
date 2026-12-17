// @refresh
import React, { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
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
import { useSwapInputsController } from '@/__swaps__/screens/Swap/hooks/useSwapInputsController';
import { NavigationSteps, useSwapNavigation } from '@/__swaps__/screens/Swap/hooks/useSwapNavigation';
import { useSwapSettings } from '@/__swaps__/screens/Swap/hooks/useSwapSettings';
import { useSwapTextStyles } from '@/__swaps__/screens/Swap/hooks/useSwapTextStyles';
import { SwapWarningType, useSwapWarning } from '@/__swaps__/screens/Swap/hooks/useSwapWarning';
import { type ExtendedAnimatedAssetWithColors, type ParsedSearchAsset, type ParsedUserAsset } from '@/__swaps__/types/assets';
import { isEvmSearchAsset, type SwapTokenListAsset } from '@/__swaps__/types/search';
import { SwapAssetType, type InputKeys } from '@/__swaps__/types/swap';
import { parseSearchAsset } from '@/__swaps__/utils/assets';
import { getInputValuesForSliderPositionWorklet, updateInputValuesAfterFlip } from '@/__swaps__/utils/flipAssets';
import { clamp, getDefaultSlippageWorklet, parseAssetAndExtend, trimTrailingZeros } from '@/__swaps__/utils/swaps';
import { analytics } from '@/analytics';
import { getRemoteConfig } from '@/features/config/stores/remoteConfig';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { selectSolanaSwap } from '@/features/solana/data/swapSelection';
import { divWorklet, equalWorklet, lessThanOrEqualToWorklet, mulWorklet } from '@/framework/core/safeMath';
import { type useAnimatedInterval } from '@/hooks/reanimated/useAnimatedInterval';
import * as i18n from '@/languages';
import { type RapSwapActionParameters } from '@/raps/references';
import { getAssetBalance } from '@/resources/assets/assetBalance';
import { userAssetsActions } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useStoreSharedValue } from '@/state/internal/hooks/useStoreSharedValue';
import { useIsSponsoredSwap } from '@/state/swaps/sponsoredSwapStore';
import { swapsStore } from '@/state/swaps/swapsStore';
import { SwapType, type CrosschainQuote, type Quote, type QuoteError } from '@rainbow-me/swaps';

import { useEvmFlipAssets } from '../hooks/useEvmFlipAssets';
import { useSwapExecution } from '../hooks/useSwapExecution';
import { useSwapNumberPad } from '../hooks/useSwapNumberPad';
import { useSwapOutputQuotesDisabled } from '../hooks/useSwapOutputQuotesDisabled';
import { getSwapsNavigationParams } from '../navigateToSwaps';
import { executeEvmSwap } from '../utils/executeEvmSwap';
import { explainDisabledSwapOutput } from '../utils/explainDisabledSwapOutput';
import { SwapContextProvider } from './swap-context';
import { type SwapContextValue } from './swap-context-contract';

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

export interface EvmSwapContextValue extends SwapContextValue {
  inputSearchRef: AnimatedRef<TextInput>;
  outputSearchRef: AnimatedRef<TextInput>;

  configProgress: SharedValue<NavigationSteps>;

  selectedOutputChainId: SharedValue<SupportedChainId>;
  setSelectedOutputChainId: (chainId: SupportedChainId) => void;

  handleProgressNavigation: ({ type }: { type: SwapAssetType }) => void;
  internalSelectedInputAsset: SharedValue<ExtendedAnimatedAssetWithColors | null>;
  internalSelectedOutputAsset: SharedValue<ExtendedAnimatedAssetWithColors | null>;
  setAsset: (
    selection: {
      asset: ParsedSearchAsset | null;
      didWalletChange?: boolean;
      insertUserAssetBalance?: boolean;
      percentageToSell?: number;
      type: SwapAssetType;
    },
    oppositeAsset?: ParsedSearchAsset | null
  ) => void;

  quote: SharedValue<Quote | CrosschainQuote | QuoteError | null>;
  executeSwap: () => void;
  quoteFetchingInterval: ReturnType<typeof useAnimatedInterval>;

  outputQuotesAreDisabled: DerivedValue<boolean>;
  swapInfo: DerivedValue<{
    areAllInputsZero: boolean;
    areBothAssetsSet: boolean;
    isBridging: boolean;
  }>;

  SwapSettings: ReturnType<typeof useSwapSettings>;
  SwapInputController: ReturnType<typeof useSwapInputsController>;
  AnimatedSwapStyles: ReturnType<typeof useAnimatedSwapStyles>;
  SwapNavigation: ReturnType<typeof useSwapNavigation>;
  SwapWarning: ReturnType<typeof useSwapWarning>;

  confirmButtonProps: DerivedValue<ConfirmButtonProps>;
  confirmButtonIconStyle: StyleProp<TextStyle>;

  hasEnoughFundsForGas: SharedValue<boolean | undefined>;
  gasPanelHeight: SharedValue<number>;
}

const EvmSwapContext = createContext<EvmSwapContextValue | undefined>(undefined);

interface EvmSwapProviderProps {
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

const SLIPPAGE_CONFIG = getRemoteConfig().default_slippage_bips_chainId;

export const EvmSwapProvider = ({ children }: EvmSwapProviderProps) => {
  const [{ currentCurrency, initialValues, nativeChainAssets }] = useState(() => ({
    currentCurrency: userAssetsStoreManager.getState().currency,
    initialValues: getSwapsNavigationParams(),
    nativeChainAssets: useBackendNetworksStore.getState().getChainsNativeAsset(),
  }));

  const inputSearchRef = useAnimatedRef<TextInput>();
  const outputSearchRef = useAnimatedRef<TextInput>();

  const isFetching = useSharedValue(false);
  const isQuoteStale = useSharedValue(0); // TODO: Convert this to a boolean
  const isSwapping = useSharedValue(false);

  const lastTypedInput = useSharedValue<InputKeys>(initialValues.lastTypedInput);
  const focusedInput = useSharedValue<InputKeys>(initialValues.focusedInput);

  const internalSelectedInputAsset = useSharedValue<ExtendedAnimatedAssetWithColors | null>(initialValues.inputAsset);
  const internalSelectedOutputAsset = useSharedValue<ExtendedAnimatedAssetWithColors | null>(initialValues.outputAsset);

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
  const quote = useSharedValue<Quote | CrosschainQuote | QuoteError | null>(null);
  const selectedOutputChainId = useSharedValue<SupportedChainId>(initialValues.inputAsset?.chainId || ChainId.mainnet);
  const slippage = useSharedValue(initialValues.slippage);

  const configProgress = useSharedValue<NavigationSteps>(NavigationSteps.INPUT_ELEMENT_FOCUSED);
  const inputProgress = useSharedValue(
    initialValues.outputAsset && !initialValues.inputAsset ? NavigationSteps.TOKEN_LIST_FOCUSED : NavigationSteps.INPUT_ELEMENT_FOCUSED
  );
  const outputProgress = useSharedValue(
    initialValues.outputAsset ? NavigationSteps.INPUT_ELEMENT_FOCUSED : NavigationSteps.TOKEN_LIST_FOCUSED
  );

  const SwapInputController = useSwapInputsController({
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
    quote,
    sliderPressProgress,
    sliderXPosition,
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

  const SwapSettings = useSwapSettings({
    debouncedFetchQuote,
    slippage,
  });

  const { degenMode } = SwapSettings;

  const performEvmSwap = (request: Pick<Parameters<typeof executeEvmSwap>[0], 'type' | 'parameters'>) =>
    executeEvmSwap({ ...request, isSwapping, quoteFetchingInterval, goBackOnSwapSubmit: initialValues.goBackOnSwapSubmit });

  const executeSwap = useSwapExecution({
    configProgress,
    degenMode,
    isSwapping,
    quoteFetchingInterval,
    canExecute: () => {
      'worklet';
      return !!(internalSelectedInputAsset.value && internalSelectedOutputAsset.value && quote.value && !('error' in quote.value));
    },
    submit: () => {
      'worklet';

      const inputAsset = internalSelectedInputAsset.value;
      const outputAsset = internalSelectedOutputAsset.value;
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

  const swapWarningType = useDerivedValue(() => SwapWarning.swapWarning.value.type);
  const isSponsoredSwap = useStoreSharedValue(useIsSponsoredSwap, s => s);
  const reviewPanelHeight = useDerivedValue(
    () =>
      REVIEW_SHEET_HEIGHT - REVIEW_SHEET_ROW_HEIGHT - REVIEW_SHEET_ROW_GAP - (isSponsoredSwap.value ? REVIEW_SHEET_SPONSORED_GAS_OFFSET : 0)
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
    ({ type, asset }: { type: SwapAssetType; asset: ExtendedAnimatedAssetWithColors | null }) => {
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

      inputValues.modify(values => ({ ...values, inputAmount, inputNativeValue }));
    },
    [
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

  const setAsset = useCallback<EvmSwapContextValue['setAsset']>(
    ({ asset, didWalletChange = false, insertUserAssetBalance = false, percentageToSell, type }, oppositeAsset) => {
      const extendedAsset = parseAssetAndExtend({ asset, insertUserAssetBalance: insertUserAssetBalance || didWalletChange });
      const isSettingInputAsset = type === SwapAssetType.inputAsset;
      const isSettingBothAssets = oppositeAsset !== undefined;
      const extendedOppositeAsset =
        oppositeAsset === undefined ? undefined : parseAssetAndExtend({ asset: oppositeAsset, insertUserAssetBalance: true });

      const inputAssetToSet = isSettingInputAsset ? extendedAsset : extendedOppositeAsset;

      let otherAssetBalance: ParsedUserAsset['balance'] | undefined = undefined;
      let otherAssetUniqueId: ParsedUserAsset['uniqueId'] | undefined = undefined;

      if (didWalletChange && !isSettingBothAssets) {
        const oppositeAssetBalance = getOppositeAssetBalance(extendedAsset, type);
        otherAssetBalance = oppositeAssetBalance.otherAssetBalance;
        otherAssetUniqueId = oppositeAssetBalance.otherAssetUniqueId;
      }

      runOnUI(() => {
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

        let flippedAssetOrNull: ExtendedAnimatedAssetWithColors | null = null;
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
        if (didInputAssetChange && currentInputChainId !== previousInputChainId) {
          const previousDefaultSlippage = getDefaultSlippageWorklet(previousInputChainId || ChainId.mainnet, SLIPPAGE_CONFIG);

          // If the user has not overridden the default slippage, update it
          if (slippage.value === previousDefaultSlippage) {
            newSlippage = getDefaultSlippageWorklet(currentInputChainId || ChainId.mainnet, SLIPPAGE_CONFIG);
            slippage.value = newSlippage;
          }
        }

        updateInputValues({ didFlipAssets, didInputAssetChange, didOutputAssetChange, percentageToSell });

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
      currentCurrency,
      handleProgressNavigation,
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

  // Stop auto-fetching if there is a quote error or no input asset balance
  useAnimatedReaction(
    () =>
      swapWarning.value.type === SwapWarningType.no_quote_available ||
      swapWarning.value.type === SwapWarningType.no_route_found ||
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

    if (!enoughFundsForSwap && hasEnoughFundsForGas.value !== undefined) {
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

    const isQuoteError = quote.value && 'error' in quote.value;
    const isLoadingGas = !isQuoteError && hasEnoughFundsForGas.value === undefined;
    const isReviewSheetOpen = configProgress.value === NavigationSteps.SHOW_REVIEW || degenMode.value;

    const isStale =
      !!isQuoteStale.value && (currentInputMethod !== 'slider' || sliderPressProgress.value === SLIDER_COLLAPSED_HEIGHT / SLIDER_HEIGHT);

    if ((isFetching.value || isLoadingGas || isStale) && !isQuoteError) {
      const disabled = (isReviewSheetOpen && (isFetching.value || isLoadingGas || isStale)) || !quote.value;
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

    if (hasEnoughFundsForGas.value === false) {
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

  const inputActionsDisabled = useDerivedValue(() => isSwapping.value || configProgress.value === NavigationSteps.SHOW_REVIEW);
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
      if (!isEvmSearchAsset(token)) {
        const input = internalSelectedInputAsset.value;
        const selectedOutput = internalSelectedOutputAsset.value;
        selectSolanaSwap({
          inputAsset: output ? input : token,
          outputAsset: output ? token : selectedOutput,
          amount: output && input ? String(SwapInputController.inputValues.value.inputAmount || '0') : '0',
        });
        return;
      }
      runOnUI(() => {
        const opposite = output ? internalSelectedInputAsset.value : internalSelectedOutputAsset.value;
        const selected = output ? internalSelectedOutputAsset.value : internalSelectedInputAsset.value;
        if (opposite && (!output || !equalWorklet(opposite.maxSwappableAmount, '0')) && token.uniqueId !== selected?.uniqueId) {
          isQuoteStale.value = 1;
          isFetching.value = true;
        }
      })();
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
    [internalSelectedInputAsset, internalSelectedOutputAsset, SwapInputController, isQuoteStale, isFetching, setAsset]
  );

  const handleFlipAssets = useEvmFlipAssets({
    SwapInputController,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isQuoteStale,
    selectedOutputChainId,
    setAsset,
  });

  const value = {
    handleFlipAssets,
    selectListAsset,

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

    SwapSettings,
    SwapInputController,
    AnimatedSwapStyles,
    SwapTextStyles,
    SwapNavigation,
    SwapWarning,

    confirmButtonProps,
    confirmButtonIconStyle,

    hasEnoughFundsForGas,
    gasPanelHeight,
    inputActionsDisabled,
    numberPad,
    onOutputInputDisabled: explainDisabledSwapOutput,
  } satisfies EvmSwapContextValue;
  return (
    <EvmSwapContext.Provider value={value}>
      <SwapContextProvider value={value}>{children}</SwapContextProvider>
    </EvmSwapContext.Provider>
  );
};

function getOppositeAssetBalance(
  extendedAsset: ExtendedAnimatedAssetWithColors | null,
  type: SwapAssetType
): {
  otherAssetBalance: ExtendedAnimatedAssetWithColors['balance'] | undefined;
  otherAssetUniqueId: ExtendedAnimatedAssetWithColors['uniqueId'] | undefined;
} {
  const isSettingInputAsset = type === SwapAssetType.inputAsset;
  const { inputAsset, outputAsset } = swapsStore.getState();

  let otherAssetBalance: ExtendedAnimatedAssetWithColors['balance'] | undefined = undefined;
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
  asset: ExtendedAnimatedAssetWithColors | null;
  didFlipAssets: boolean;
  didOppositeAssetChange: boolean;
  didSelectedAssetChange: boolean;
  insertUserAssetBalance: boolean;
  flippedAssetOrNull: ExtendedAnimatedAssetWithColors | null;
  newSlippage: string | undefined;
  otherSelectedAsset: ExtendedAnimatedAssetWithColors | null;
  type: SwapAssetType;
}) {
  if (didSelectedAssetChange || didOppositeAssetChange) {
    if (didFlipAssets) {
      swapsStore.setState({
        [type === SwapAssetType.inputAsset ? SwapAssetType.outputAsset : SwapAssetType.inputAsset]: flippedAssetOrNull,
        [type]: otherSelectedAsset,
        ...(newSlippage && { slippage: newSlippage }),
      });
    } else {
      const assetToSet =
        didSelectedAssetChange && asset && insertUserAssetBalance
          ? { ...asset, balance: getAssetBalance({ uniqueId: asset.uniqueId })?.balance || asset.balance }
          : asset;

      swapsStore.setState({
        ...(didSelectedAssetChange && { [type]: assetToSet }),
        ...(didOppositeAssetChange && {
          [type === SwapAssetType.inputAsset ? SwapAssetType.outputAsset : SwapAssetType.inputAsset]: otherSelectedAsset,
        }),
        ...(newSlippage && { slippage: newSlippage }),
      });
    }
  }

  analytics.track(analytics.event.swapsSelectedAsset, {
    asset,
    otherAsset: otherSelectedAsset,
    type,
  });
}

export const useEvmSwapContext = () => {
  const context = useContext(EvmSwapContext);
  if (context === undefined) {
    throw new Error('useEvmSwapContext must be used within an EvmSwapProvider');
  }
  return context;
};
