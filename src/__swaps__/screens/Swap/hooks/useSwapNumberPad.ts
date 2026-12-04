import { useAnimatedStyle, useDerivedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { NavigationSteps } from '@/__swaps__/screens/Swap/hooks/useSwapNavigation';
import { type InputKeys } from '@/__swaps__/types/swap';
import { stripNonDecimalNumbers } from '@/__swaps__/utils/swaps';
import { TIMING_CONFIGS } from '@/components/animations/animationConfigs';
import { supportedCurrencies as supportedNativeCurrencies } from '@/features/currency/supportedCurrencies';
import { type NativeCurrencyKey } from '@/features/currency/types';
import { equalWorklet } from '@/framework/core/safeMath';

import { type useSwapInputState } from './useSwapInputState';

type ReadonlySharedValue<T> = { readonly value: T };
const getFormattedInputKey = (inputKey: InputKeys) => {
  'worklet';
  switch (inputKey) {
    case 'inputAmount':
      return 'formattedInputAmount';
    case 'inputNativeValue':
      return 'formattedInputNativeValue';
    case 'outputAmount':
      return 'formattedOutputAmount';
    case 'outputNativeValue':
      return 'formattedOutputNativeValue';
  }
};

export function useSwapNumberPad({
  nativeCurrency,
  SwapInputController,
  configProgress,
  focusedInput,
  internalSelectedInputAsset,
  internalSelectedOutputAsset,
  isQuoteStale,
  outputQuotesAreDisabled,
}: {
  nativeCurrency: NativeCurrencyKey;
  SwapInputController: Pick<
    ReturnType<typeof useSwapInputState>,
    | 'inputMethod'
    | 'inputNativePrice'
    | 'inputValues'
    | 'outputNativePrice'
    | 'quoteFetchingInterval'
    | 'formattedInputAmount'
    | 'formattedInputNativeValue'
    | 'formattedOutputAmount'
    | 'formattedOutputNativeValue'
  >;
  configProgress: SharedValue<number>;
  focusedInput: SharedValue<InputKeys>;
  internalSelectedInputAsset: ReadonlySharedValue<{ decimals: number } | null>;
  internalSelectedOutputAsset: ReadonlySharedValue<{ decimals: number } | null>;
  isQuoteStale: SharedValue<number>;
  outputQuotesAreDisabled: ReadonlySharedValue<boolean>;
}) {
  const { inputMethod, inputNativePrice, inputValues, outputNativePrice, quoteFetchingInterval } = SwapInputController;
  const removeFormatting = (inputKey: InputKeys) => {
    'worklet';
    return stripNonDecimalNumbers(SwapInputController[getFormattedInputKey(inputKey)].value);
  };

  const ignoreChange = ({ currentValue, addingDecimal = false }: { currentValue?: string; addingDecimal?: boolean }) => {
    'worklet';
    const inputKey = focusedInput.value;

    // ignore when: outputQuotesAreDisabled and we are updating the output amount or output native value
    if ((inputKey === 'outputAmount' || inputKey === 'outputNativeValue') && outputQuotesAreDisabled.value) {
      return true;
    }

    // ignore when: number of entered decimal places exceeds max precision
    if (inputKey === 'inputAmount' || (inputKey === 'outputAmount' && currentValue?.includes('.'))) {
      const isInputFocused = inputKey === 'inputAmount';
      const currentDecimals = currentValue?.split('.')?.[1]?.length ?? -1;
      const maxDecimals = (isInputFocused ? internalSelectedInputAsset.value?.decimals : internalSelectedOutputAsset.value?.decimals) ?? 18;
      if (currentDecimals >= maxDecimals) return true;
    }

    // ignore when: corresponding asset does not have a price and we are updating native inputs
    if ((inputKey === 'outputNativeValue' && !outputNativePrice.value) || (inputKey === 'inputNativeValue' && !inputNativePrice.value)) {
      return true;
    }

    // ignore when: decimals exceed native currency decimals
    if (currentValue) {
      const currentValueDecimals = currentValue.split('.')?.[1]?.length ?? -1;
      const nativeCurrencyDecimals = supportedNativeCurrencies[nativeCurrency].decimals;

      const isNativePlaceholderValue = equalWorklet(currentValue, 0) && inputMethod.value !== inputKey;

      if (addingDecimal && nativeCurrencyDecimals === 0) {
        return true;
      } else if (
        (inputKey === 'inputNativeValue' || inputKey === 'outputNativeValue') &&
        !isNativePlaceholderValue &&
        currentValueDecimals >= nativeCurrencyDecimals
      ) {
        return true;
      }
    }
    return false;
  };

  const addNumber = (number?: number) => {
    'worklet';
    const inputKey = focusedInput.value;
    const currentValue = removeFormatting(inputKey);

    if (ignoreChange({ currentValue })) return;

    // Immediately stop the quote fetching interval
    quoteFetchingInterval.stop();

    const currentInputMethod = inputMethod.value;

    const isNativePlaceholderValue =
      equalWorklet(currentValue, 0) &&
      currentInputMethod !== inputKey &&
      (inputKey === 'inputNativeValue' || inputKey === 'outputNativeValue');

    const newValue = currentValue === '0' || isNativePlaceholderValue ? `${number}` : `${currentValue}${number}`;

    // For a uint256, the maximum value is:
    // 2e256 − 1 = 115792089237316195423570985008687907853269984665640564039457584007913129639935
    // This value has 78 digits.
    if (newValue.length > 78) return;

    // Make the quote stale only when the number in the input actually changes
    if (Number(newValue) !== 0 && !(currentValue.includes('.') && number === 0)) {
      isQuoteStale.value = 1;
    }

    if (currentInputMethod !== inputKey) {
      inputMethod.value = inputKey;
    }

    inputValues.modify(value => ({
      ...value,
      [inputKey]: newValue,
    }));
  };

  const addDecimalPoint = () => {
    'worklet';
    const inputKey = focusedInput.value;
    const currentValue = removeFormatting(inputKey);

    if (ignoreChange({ currentValue, addingDecimal: true })) {
      return;
    }

    if (!currentValue.includes('.')) {
      if (inputMethod.value !== inputKey) {
        inputMethod.value = inputKey;
      }

      const newValue = `${currentValue}.`;

      inputValues.modify(values => ({
        ...values,
        [inputKey]: newValue,
      }));
    }
  };

  const deleteLastCharacter = () => {
    'worklet';

    if (ignoreChange({})) {
      return;
    }

    const inputKey = focusedInput.value;

    if (inputMethod.value !== inputKey) {
      inputMethod.value = inputKey;
    }

    const currentValue = removeFormatting(inputKey);
    // Handle deletion, ensuring a placeholder zero remains if the entire number is deleted
    const newValue = currentValue.length > 1 ? currentValue.slice(0, -1) : 0;

    // Make the quote stale only when the number in the input actually changes
    if (!currentValue.endsWith('.') && !equalWorklet(currentValue, newValue)) {
      isQuoteStale.value = 1;
    }

    if (newValue === 0) {
      inputValues.modify(values => ({
        ...values,
        inputAmount: 0,
        inputNativeValue: 0,
        outputAmount: 0,
        outputNativeValue: 0,
      }));
    } else {
      inputValues.modify(values => ({
        ...values,
        [inputKey]: newValue,
      }));
    }
  };

  const numpadContainerStyles = useAnimatedStyle(() => {
    return {
      opacity:
        configProgress.value === NavigationSteps.SHOW_REVIEW ||
        configProgress.value === NavigationSteps.SHOW_GAS ||
        configProgress.value === NavigationSteps.SHOW_SETTINGS
          ? withTiming(0, TIMING_CONFIGS.fadeConfig)
          : withTiming(1, TIMING_CONFIGS.fadeConfig),
    };
  });

  const canDelete = useDerivedValue(() => inputValues.value[focusedInput.value] !== 0);
  return { canDelete, addNumber, addDecimalPoint, deleteLastCharacter, numpadContainerStyles };
}
