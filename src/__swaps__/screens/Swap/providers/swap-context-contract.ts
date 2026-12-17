import { type TextInput } from 'react-native';

import { type AnimatedRef, type DerivedValue, type SharedValue } from 'react-native-reanimated';

import { type useAnimatedSwapStyles } from '@/__swaps__/screens/Swap/hooks/useAnimatedSwapStyles';
import { type useSwapNavigation } from '@/__swaps__/screens/Swap/hooks/useSwapNavigation';
import { type useSwapNumberPad } from '@/__swaps__/screens/Swap/hooks/useSwapNumberPad';
import { type useSwapTextStyles } from '@/__swaps__/screens/Swap/hooks/useSwapTextStyles';
import { type ExtendedAnimatedAssetWithColors } from '@/__swaps__/types/assets';
import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { type InputKeys, type InputMethods, type InputValues } from '@/__swaps__/types/swap';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type useAnimatedInterval } from '@/hooks/reanimated/useAnimatedInterval';

// Consumers can read shared or derived values without gaining permission to replace selected assets.
type ReadableSharedValue<T> = Readonly<Pick<SharedValue<T>, 'value'>>;

export type SwapDisplayAsset = { uniqueId: string; chainId: SupportedChainId } & Pick<
  ExtendedAnimatedAssetWithColors,
  | 'symbol'
  | 'decimals'
  | 'icon_url'
  | 'balance'
  | 'maxSwappableAmount'
  | 'nativePrice'
  | 'color'
  | 'textColor'
  | 'shadowColor'
  | 'mixedShadowColor'
  | 'tintedBackgroundColor'
  | 'highContrastColor'
>;

/** Common presentation state. Raw quotes, gas policy and signing handles belong to the execution implementation. */
export interface SwapContextValue {
  selectListAsset: (asset: SwapTokenListAsset, output: boolean) => void;
  inputSearchRef: AnimatedRef<TextInput>;
  outputSearchRef: AnimatedRef<TextInput>;
  selectedOutputChainId: SharedValue<SupportedChainId>;
  setSelectedOutputChainId: (chainId: SupportedChainId) => void;
  internalSelectedInputAsset: ReadableSharedValue<SwapDisplayAsset | null>;
  internalSelectedOutputAsset: ReadableSharedValue<SwapDisplayAsset | null>;

  focusedInput: SharedValue<InputKeys>;
  lastTypedInput: SharedValue<InputKeys>;
  configProgress: SharedValue<number>;
  inputProgress: SharedValue<number>;
  outputProgress: SharedValue<number>;
  sliderPressProgress: SharedValue<number>;
  sliderXPosition: SharedValue<number>;

  isFetching: SharedValue<boolean>;
  isSwapping: SharedValue<boolean>;
  isQuoteStale: SharedValue<number>;
  outputQuotesAreDisabled: ReadableSharedValue<boolean>;
  swapInfo: ReadableSharedValue<{ areAllInputsZero: boolean; areBothAssetsSet: boolean; isBridging: boolean }>;

  SwapInputController: {
    inputMethod: SharedValue<InputMethods>;
    inputValues: SharedValue<InputValues>;
    inputNativePrice: DerivedValue<number>;
    outputNativePrice: DerivedValue<number>;
    formattedInputAmount: DerivedValue<string>;
    formattedOutputAmount: DerivedValue<string>;
    formattedInputNativeValue: DerivedValue<string>;
    formattedOutputNativeValue: DerivedValue<string>;
    quoteFetchingInterval: ReturnType<typeof useAnimatedInterval>;
    /** UI-thread worklet. */
    setValueToMaxSwappableAmount: () => void;
    /** JS callback; the slider invokes it through runOnJS. */
    onChangedPercentage: (percentage: number) => void;
  };
  SwapTextStyles: ReturnType<typeof useSwapTextStyles>;
  AnimatedSwapStyles: ReturnType<typeof useAnimatedSwapStyles>;
  /** UI-thread worklet. The runtime owns selection updates and quote invalidation. */
  handleFlipAssets: () => void;
  SwapNavigation: ReturnType<typeof useSwapNavigation>;
  inputActionsDisabled: ReadableSharedValue<boolean>;
  numberPad: ReturnType<typeof useSwapNumberPad>;
  onOutputInputDisabled?: () => void;
}
