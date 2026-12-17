import React from 'react';
import { StyleSheet, View } from 'react-native';

import Animated, { runOnJS, useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { SwapInputValuesCaret } from '@/__swaps__/screens/Swap/components/SwapInputValuesCaret';
import { GestureHandlerButton } from '@/components/buttons/GestureHandlerButton';
import { AnimatedText } from '@/design-system';

import { useSwapContext } from '../providers/swap-context';

export function SwapNativeInput({ nativeInputType }: { nativeInputType: 'inputNativeValue' | 'outputNativeValue' }) {
  const state = useSwapContext();
  const { inputActionsDisabled, onOutputInputDisabled: handleTapWhileDisabled } = state;
  const {
    focusedInput,
    outputQuotesAreDisabled,
    SwapTextStyles,
    SwapInputController: { formattedInputNativeValue, formattedOutputNativeValue, inputNativePrice, outputNativePrice },
  } = state;

  const formattedNativeInput = nativeInputType === 'inputNativeValue' ? formattedInputNativeValue : formattedOutputNativeValue;

  const textStyle = nativeInputType === 'inputNativeValue' ? SwapTextStyles.inputNativeValueStyle : SwapTextStyles.outputNativeValueStyle;

  const nativeCurrencySymbol = useDerivedValue(() => formattedNativeInput.value.slice(0, 1));
  const formattedNativeValue = useDerivedValue(() => formattedNativeInput.value.slice(1));

  const disabled = useDerivedValue(() => {
    if (inputActionsDisabled.value) return true;
    if (nativeInputType === 'outputNativeValue' && outputQuotesAreDisabled.value) return true;

    // disable caret and pointer events for native inputs when corresponding asset is missing price
    const assetPrice = nativeInputType === 'inputNativeValue' ? inputNativePrice.value : outputNativePrice.value;
    return !assetPrice;
  });

  const pointerEventsStyle = useAnimatedStyle(() => {
    return {
      pointerEvents: disabled.value ? 'none' : 'box-only',
    };
  });

  return (
    <GestureHandlerButton
      disableHaptics
      disableScale
      hitSlop={8}
      onPressWorklet={() => {
        'worklet';
        if (inputActionsDisabled.value) return;
        if (outputQuotesAreDisabled.value && nativeInputType === 'outputNativeValue') {
          if (handleTapWhileDisabled) runOnJS(handleTapWhileDisabled)();
        } else {
          focusedInput.value = nativeInputType;
        }
      }}
    >
      <Animated.View style={[styles.nativeRowContainer, pointerEventsStyle]}>
        <AnimatedText color="labelTertiary" numberOfLines={1} size="17pt" style={textStyle} weight="heavy">
          {nativeCurrencySymbol}
        </AnimatedText>
        <View style={styles.nativeContainer}>
          <AnimatedText color="labelTertiary" numberOfLines={1} size="17pt" style={textStyle} weight="heavy">
            {formattedNativeValue}
          </AnimatedText>
          <SwapInputValuesCaret inputCaretType={nativeInputType} disabled={disabled} />
        </View>
      </Animated.View>
    </GestureHandlerButton>
  );
}

export const styles = StyleSheet.create({
  nativeContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 17,
    pointerEvents: 'box-only',
  },
  nativeRowContainer: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
