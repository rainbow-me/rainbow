import React, { useState } from 'react';
import { Platform, StyleSheet } from 'react-native';

import Animated from 'react-native-reanimated';
import { ScreenCornerRadius } from 'react-native-screen-corner-radius';

import { AbsolutePortalRoot } from '@/components/AbsolutePortal';
import { Page } from '@/components/layout';
import { navbarHeight } from '@/components/navbar/Navbar';
import { Box } from '@/design-system';
import { useDelayedMount } from '@/hooks/useDelayedMount';
import safeAreaInsetValues from '@/utils/safeAreaInsetValues';

import { useSwapContext } from '../providers/swap-context';
import { FlipButton } from './FlipButton';
import { SliderAndKeyboard } from './SliderAndKeyboard';
import { SwapBackground } from './SwapBackground';
import { SwapBottomPanel } from './SwapBottomPanel';
import { SwapInputAsset } from './SwapInputAsset';
import { SwapNavbar } from './SwapNavbar';
import { SwapOutputAsset } from './SwapOutputAsset';
import { SwapObservers, SwapQuoteDetails } from './SwapScreenDetails';

export function SwapScreenLayout() {
  return (
    <>
      <Box as={Page} style={styles.rootViewBackground} testID="swap-screen" width="full">
        <SwapBackground />
        <Box alignItems="center" height="full" paddingTop={{ custom: safeAreaInsetValues.top + (navbarHeight - 12) + 29 }} width="full">
          <SwapInputAsset />
          <FlipButton />
          <SwapOutputAsset />
          <SliderAndKeyboardAndBottomControls />
          <SwapQuoteDetails />
        </Box>
        <SwapNavbar />
      </Box>
      <AbsolutePortalRoot />
      <SwapObservers />
    </>
  );
}

const SliderAndKeyboardAndBottomControls = () => {
  const { AnimatedSwapStyles, swapInfo } = useSwapContext();
  const [skipDelayedMount] = useState(() => swapInfo.value.areBothAssetsSet);
  const shouldMount = useDelayedMount({ skipDelayedMount });

  if (!shouldMount) {
    return null;
  }

  return (
    <Box as={Animated.View} style={[StyleSheet.absoluteFill, AnimatedSwapStyles.bottomControlsStyle]}>
      <SliderAndKeyboard />
      <SwapBottomPanel />
    </Box>
  );
};

export const styles = StyleSheet.create({
  rootViewBackground: {
    borderTopLeftRadius: Platform.OS === 'android' ? 20 : ScreenCornerRadius,
    borderTopRightRadius: Platform.OS === 'android' ? 20 : ScreenCornerRadius,
    borderBottomLeftRadius: Platform.OS === 'android' ? 0 : ScreenCornerRadius,
    borderBottomRightRadius: Platform.OS === 'android' ? 0 : ScreenCornerRadius,
    flex: 1,
    overflow: 'hidden',
  },
});
