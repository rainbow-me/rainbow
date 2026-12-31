import React, { type ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { Box, Separator, useColorMode } from '@/design-system';
import { LIGHT_SEPARATOR_COLOR, SEPARATOR_COLOR, THICK_BORDER_WIDTH } from '@/styles/constants';

import { useBottomPanelGestureHandler } from '../hooks/useBottomPanelGestureHandler';
import { NavigationSteps } from '../hooks/useSwapNavigation';
import { useSwapContext } from '../providers/swap-context';

export function SwapBottomPanelFrame({ children }: { children: ReactNode }) {
  const { AnimatedSwapStyles } = useSwapContext();
  const { swipeToDismissGesture, gestureY } = useBottomPanelGestureHandler();
  const gestureHandlerStyles = useAnimatedStyle(() => ({ transform: [{ translateY: gestureY.value }] }));
  return (
    <GestureDetector gesture={swipeToDismissGesture}>
      <Animated.View
        testID="swap-bottom-panel-wrapper"
        style={[styles.wrapper, gestureHandlerStyles, AnimatedSwapStyles.keyboardStyle, AnimatedSwapStyles.swapActionWrapperStyle]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

export function SwapActionRow({ fee, children }: { fee: ReactNode; children: ReactNode }) {
  const { isDarkMode } = useColorMode();
  const { configProgress } = useSwapContext();
  const gasButtonVisibilityStyle = useAnimatedStyle(() => ({
    display:
      configProgress.value === NavigationSteps.SHOW_REVIEW ||
      configProgress.value === NavigationSteps.SHOW_GAS ||
      configProgress.value === NavigationSteps.SHOW_SETTINGS
        ? 'none'
        : 'flex',
  }));
  return (
    <Box
      alignItems="center"
      flexDirection="row"
      height={{ custom: 48 }}
      justifyContent="center"
      style={{ alignSelf: 'center' }}
      width="full"
      zIndex={20}
    >
      <Animated.View
        style={[
          gasButtonVisibilityStyle,
          { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'center', paddingRight: 12 },
        ]}
      >
        {fee}
        <Box height={{ custom: 32 }}>
          <Separator color={{ custom: isDarkMode ? SEPARATOR_COLOR : LIGHT_SEPARATOR_COLOR }} direction="vertical" thickness={1} />
        </Box>
      </Animated.View>
      {children}
    </Box>
  );
}
const styles = StyleSheet.create({
  wrapper: {
    borderCurve: 'continuous',
    borderWidth: THICK_BORDER_WIDTH,
    overflow: 'hidden',
    paddingBottom: 16 - THICK_BORDER_WIDTH,
    position: 'absolute',
    zIndex: 15,
  },
});
