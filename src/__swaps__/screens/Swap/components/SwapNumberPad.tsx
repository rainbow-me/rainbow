import React from 'react';
import { Platform } from 'react-native';

import Animated, {
  Easing,
  interpolateColor,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { triggerHaptics } from 'react-native-turbo-haptics';

import { CUSTOM_KEYBOARD_HEIGHT, LONG_PRESS_DELAY_DURATION, LONG_PRESS_REPEAT_DURATION } from '@/__swaps__/screens/Swap/constants';
import { useSwapContext } from '@/__swaps__/screens/Swap/providers/swap-provider';
import { TIMING_CONFIGS } from '@/components/animations/animationConfigs';
import { GestureHandlerButton } from '@/components/buttons/GestureHandlerButton';
import { Bleed, Box, Columns, HitSlop, Separator, Text, useColorMode, useForegroundColor } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { colors } from '@/styles';
import { LIGHT_SEPARATOR_COLOR, SEPARATOR_COLOR, THICK_BORDER_WIDTH } from '@/styles/constants';

import { useSwapNumberPad } from '../hooks/useSwapNumberPad';

type numberPadCharacter = number | 'backspace' | '.';

export const SwapNumberPad = () => {
  const nativeCurrency = userAssetsStoreManager(state => state.currency);
  const {
    SwapInputController,
    configProgress,
    focusedInput,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isQuoteStale,
    outputQuotesAreDisabled,
  } = useSwapContext();

  const { canDelete, addNumber, addDecimalPoint, deleteLastCharacter, numpadContainerStyles } = useSwapNumberPad({
    nativeCurrency,
    SwapInputController,
    configProgress,
    focusedInput,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isQuoteStale,
    outputQuotesAreDisabled,
  });

  return (
    <SwapNumberPadView
      style={numpadContainerStyles}
      canDelete={canDelete}
      addNumber={addNumber}
      addDecimalPoint={addDecimalPoint}
      deleteLastCharacter={deleteLastCharacter}
    />
  );
};

export function SwapNumberPadView({
  style,
  canDelete,
  addNumber,
  addDecimalPoint,
  deleteLastCharacter,
}: {
  style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
  canDelete: { readonly value: boolean };
  addNumber: (number?: number) => void;
  addDecimalPoint: () => void;
  deleteLastCharacter: () => void;
}) {
  const { isDarkMode } = useColorMode();
  const longPressTimer = useSharedValue(0);
  return (
    <Box as={Animated.View} style={style} height={{ custom: CUSTOM_KEYBOARD_HEIGHT }} paddingHorizontal="6px" width="full">
      <Box style={{ gap: 6 }} width="full">
        <Bleed horizontal="6px">
          <Separator
            color={{
              custom: isDarkMode ? SEPARATOR_COLOR : LIGHT_SEPARATOR_COLOR,
            }}
            thickness={1}
          />
        </Bleed>
        <Columns space="6px">
          <NumberPadKey canDelete={canDelete} char={1} onPressWorklet={addNumber} />
          <NumberPadKey canDelete={canDelete} char={2} onPressWorklet={addNumber} />
          <NumberPadKey canDelete={canDelete} char={3} onPressWorklet={addNumber} />
        </Columns>
        <Columns space="6px">
          <NumberPadKey canDelete={canDelete} char={4} onPressWorklet={addNumber} />
          <NumberPadKey canDelete={canDelete} char={5} onPressWorklet={addNumber} />
          <NumberPadKey canDelete={canDelete} char={6} onPressWorklet={addNumber} />
        </Columns>
        <Columns space="6px">
          <NumberPadKey canDelete={canDelete} char={7} onPressWorklet={addNumber} />
          <NumberPadKey canDelete={canDelete} char={8} onPressWorklet={addNumber} />
          <NumberPadKey canDelete={canDelete} char={9} onPressWorklet={addNumber} />
        </Columns>
        <Columns space="6px">
          <NumberPadKey canDelete={canDelete} char="." onPressWorklet={addDecimalPoint} transparent />
          <NumberPadKey canDelete={canDelete} char={0} onPressWorklet={addNumber} />
          <NumberPadKey
            canDelete={canDelete}
            char="backspace"
            longPressTimer={longPressTimer}
            onPressWorklet={deleteLastCharacter}
            small
            transparent
          />
        </Columns>
      </Box>
    </Box>
  );
}

const NumberPadKey = ({
  char,
  canDelete,
  longPressTimer,
  onPressWorklet,
  small,
  transparent,
}: {
  char: numberPadCharacter;
  canDelete: { readonly value: boolean };
  longPressTimer?: SharedValue<number>;
  onPressWorklet: (number?: number) => void;
  small?: boolean;
  transparent?: boolean;
}) => {
  const { isDarkMode } = useColorMode();

  const pressProgress = useSharedValue(0);

  const scale = useDerivedValue(() => {
    return withTiming(pressProgress.value === 1 ? 0.95 : 1, TIMING_CONFIGS.buttonPressConfig);
  });

  const backgroundColorProgress = useDerivedValue(() => {
    return pressProgress.value === 1
      ? withTiming(1, {
          duration: 50,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
        })
      : withTiming(0);
  });

  const separator = useForegroundColor('separator');
  const separatorSecondary = useForegroundColor('separatorSecondary');
  const separatorTertiary = useForegroundColor('separatorTertiary');

  useAnimatedReaction(
    () => Math.floor(((longPressTimer?.value ?? 0) * 1000) / LONG_PRESS_REPEAT_DURATION),
    (current, previous) => {
      if (
        pressProgress.value === 1 &&
        longPressTimer !== undefined &&
        previous &&
        current > previous &&
        current > Math.floor(LONG_PRESS_DELAY_DURATION / LONG_PRESS_REPEAT_DURATION)
      ) {
        if (canDelete.value) {
          triggerHaptics('selection');
          onPressWorklet();
        }
      } else if (longPressTimer !== undefined) {
        longPressTimer.value === 0;
      }
    },
    []
  );

  const pressStyle = useAnimatedStyle(() => {
    const fill = isDarkMode ? separatorSecondary : 'rgba(255, 255, 255, 0.72)';
    const pressedFill = isDarkMode ? separator : 'rgba(255, 255, 255, 1)';

    const backgroundColor = transparent ? opacity(fill, 0) : fill;
    const pressedColor = transparent ? fill : pressedFill;

    return {
      backgroundColor: interpolateColor(backgroundColorProgress.value, [0, 1], [backgroundColor, pressedColor]),
      transform: [
        {
          scale: scale.value,
        },
      ],
    };
  }, [isDarkMode]);

  return (
    <HitSlop space="3px">
      <GestureHandlerButton
        disableScale
        longPressDuration={0}
        onLongPressEndWorklet={() => {
          'worklet';
          pressProgress.value = 0;
          if (longPressTimer !== undefined) {
            longPressTimer.value = 0;
          }
        }}
        onLongPressWorklet={() => {
          'worklet';
          pressProgress.value = 1;
          if (typeof char === 'number') {
            onPressWorklet(char);
          } else {
            onPressWorklet();
          }

          if (longPressTimer !== undefined && char === 'backspace') {
            longPressTimer.value = 0;
            longPressTimer.value = withTiming(10, { duration: 10000, easing: Easing.linear });
          } else {
            pressProgress.value = withDelay(500, withTiming(0, { duration: 0 }));
          }
        }}
      >
        <Animated.View
          style={[
            !transparent && {
              borderColor: isDarkMode ? separatorTertiary : 'transparent',
              borderCurve: 'continuous',
              borderWidth: Platform.OS === 'ios' ? THICK_BORDER_WIDTH : 0,
              shadowColor: isDarkMode ? 'transparent' : colors.dark,
              shadowOffset: {
                width: 0,
                height: isDarkMode ? 4 : 4,
              },
              shadowOpacity: isDarkMode ? 0 : 0.1,
              shadowRadius: 6,
            },
            {
              alignItems: 'center',
              borderRadius: 8,
              height: 46,
              justifyContent: 'center',
            },
            pressStyle,
          ]}
        >
          <Text align="center" color="label" size={small ? '22pt' : '26pt'} weight="semibold">
            {char === 'backspace' ? '􀆛' : char}
          </Text>
        </Animated.View>
      </GestureHandlerButton>
    </HitSlop>
  );
};
