import React from 'react';
import { Platform, StyleSheet } from 'react-native';

import Animated, { useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';

import { useSwapContext } from '@/__swaps__/screens/Swap/providers/swap-context';
import { getColorValueForThemeWorklet } from '@/__swaps__/utils/swaps';
import { AnimatedBlurView } from '@/components/AnimatedComponents/AnimatedBlurView';
import { AnimatedSpinner } from '@/components/animations/AnimatedSpinner';
import { TIMING_CONFIGS } from '@/components/animations/animationConfigs';
import { GestureHandlerButton } from '@/components/buttons/GestureHandlerButton';
import { Bleed, Box, globalColors, IconContainer, Text, useColorMode } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { SEPARATOR_COLOR } from '@/styles/constants';

export const FlipButton = () => {
  const { isDarkMode } = useColorMode();

  const { AnimatedSwapStyles, internalSelectedOutputAsset, handleFlipAssets } = useSwapContext();

  const flipButtonInnerStyles = useAnimatedStyle(() => {
    return {
      shadowColor: isDarkMode
        ? globalColors.grey100
        : getColorValueForThemeWorklet(internalSelectedOutputAsset.value?.mixedShadowColor, false),
    };
  });

  return (
    <Box
      alignItems="center"
      as={Animated.View}
      justifyContent="center"
      style={[AnimatedSwapStyles.flipButtonStyle, AnimatedSwapStyles.focusedSearchStyle, { height: 12, width: 28, zIndex: 10 }]}
      testID="flip-button"
    >
      <Box
        as={Animated.View}
        style={[
          flipButtonInnerStyles,
          {
            shadowOffset: {
              width: 0,
              height: isDarkMode ? 4 : 4,
            },
            elevation: 8,
            shadowOpacity: isDarkMode ? 0.3 : 0.1,
            shadowRadius: isDarkMode ? 6 : 8,
          },
        ]}
      >
        <GestureHandlerButton onPressWorklet={handleFlipAssets} scaleTo={0.8} style={{ paddingHorizontal: 10 }}>
          <Box alignItems="center" justifyContent="center" style={styles.flipButtonContainer}>
            <AnimatedBlurView
              blurIntensity={10}
              blurStyle={isDarkMode ? 'regular' : 'light'}
              style={[
                AnimatedSwapStyles.flipButtonFetchingStyle,
                styles.flipButton,
                {
                  backgroundColor: Platform.OS === 'android' ? (isDarkMode ? globalColors.blueGrey100 : globalColors.white100) : undefined,
                  borderColor: isDarkMode ? SEPARATOR_COLOR : opacity(globalColors.white100, 0.5),
                },
              ]}
            />
            <IconContainer size={24} opacity={isDarkMode ? 0.6 : 0.8}>
              <Box alignItems="center" justifyContent="center">
                <Bleed bottom={{ custom: Platform.OS === 'ios' ? 0.5 : 4 }}>
                  <Text align="center" color="labelTertiary" size="icon 13px" weight="heavy">
                    􀆈
                  </Text>
                </Bleed>
              </Box>
            </IconContainer>
          </Box>
        </GestureHandlerButton>
      </Box>
      <Box pointerEvents="none" position="absolute">
        <SpinnerComponent />
      </Box>
    </Box>
  );
};

const SpinnerComponent = () => {
  const { isDarkMode } = useColorMode();
  const { isFetching, internalSelectedOutputAsset } = useSwapContext();

  const animatedColor = useDerivedValue(() => {
    return withTiming(
      getColorValueForThemeWorklet(internalSelectedOutputAsset.value?.highContrastColor, isDarkMode),
      TIMING_CONFIGS.slowFadeConfig
    );
  });

  return (
    <AnimatedSpinner
      color={animatedColor}
      isLoading={isFetching}
      requireSrc={require('@/assets/swapSpinner.png')}
      scaleInFrom={1}
      size={32}
    />
  );
};

const styles = StyleSheet.create({
  flipButton: {
    borderRadius: 15,
    height: 30,
    overflow: 'hidden',
    position: 'absolute',
    width: 30,
  },
  flipButtonContainer: {
    borderRadius: 15,
    height: 30,
    width: 30,
  },
});
