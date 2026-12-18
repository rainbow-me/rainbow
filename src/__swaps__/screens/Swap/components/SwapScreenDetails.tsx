import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';

import Animated from 'react-native-reanimated';

import { SwapAssetType } from '@/__swaps__/types/swap';
import { GestureHandlerButton } from '@/components/buttons/GestureHandlerButton';
import { Bleed, Box, globalColors, IconContainer, Text, TextShadow, useColorMode, useForegroundColor } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { DEGEN_MODE } from '@/features/config/constants/experimental';
import { useExperimentalFlag } from '@/features/config/hooks/experimentalHooks';
import { useRemoteConfig } from '@/features/config/stores/remoteConfig';
import { userAssetsActions } from '@/state/assets/userAssets';
import { userAssetsSearchActions } from '@/state/assets/userAssetsSearch';
import { useSwapsStore } from '@/state/swaps/swapsStore';
import { useWalletsStore } from '@/state/wallets/walletsStore';
import { THICK_BORDER_WIDTH } from '@/styles/constants';

import { NavigationSteps } from '../hooks/useSwapNavigation';
import { useSwapContext } from '../providers/swap-context';
import { SyncSwapStateAndSharedValues } from '../providers/SyncSwapStateAndSharedValues';
import { ExchangeRateBubble } from './ExchangeRateBubble';
import { ReviewButton } from './ReviewButton';
import { SwapRouteParamsObserver } from './SwapRouteParamsObserver';
import { SwapWarning } from './SwapWarning';

export function SwapObservers() {
  const { isSdkRoute } = useSwapContext();
  return (
    <>
      <SwapRouteParamsObserver />
      <WalletAddressObserver />
      {!isSdkRoute && <SyncSwapStateAndSharedValues />}
    </>
  );
}

const WalletAddressObserver = () => {
  const { hasEnoughFundsForGas, setAsset } = useSwapContext();
  const accountAddress = useWalletsStore(state => state.accountAddress);
  const lastAccountAddress = useRef(accountAddress);

  const setNewInputAsset = useCallback(() => {
    const preferredChainId = useSwapsStore.getState().preferredNetwork;

    userAssetsSearchActions.setChainFilter(undefined);

    setAsset({
      asset: userAssetsActions.getHighestValueAsset({ nativeAsset: 'preferred', preferredChainId }),
      didWalletChange: true,
      type: SwapAssetType.inputAsset,
    });
  }, [setAsset]);

  useEffect(() => {
    if (accountAddress !== lastAccountAddress.current) {
      hasEnoughFundsForGas.value = undefined;
      lastAccountAddress.current = accountAddress;
      setNewInputAsset();
    }
  }, [accountAddress, hasEnoughFundsForGas, setNewInputAsset]);

  return null;
};

export const SwapQuoteDetails = () => {
  const { AnimatedSwapStyles, isSdkRoute } = useSwapContext();
  const isDegenModeEnabled = useSwapsStore(s => s.degenMode);

  return (
    <Box
      as={Animated.View}
      alignItems="center"
      justifyContent="center"
      paddingVertical={'20px'}
      paddingHorizontal={'24px'}
      style={[AnimatedSwapStyles.hideWhileReviewingOrConfiguringGas]}
    >
      <Box flexDirection="row" justifyContent="space-between" width="full">
        <Box as={Animated.View} style={AnimatedSwapStyles.removeWhenNoPriceImpact}>
          <SwapWarning />
        </Box>
        <Box as={Animated.View} style={AnimatedSwapStyles.removeWhenPriceImpact}>
          <ExchangeRateBubble />
        </Box>
        {isDegenModeEnabled && !isSdkRoute && <ReviewButton />}
      </Box>
    </Box>
  );
};

export function SwapSettings() {
  const { SwapNavigation, configProgress, isSdkRoute } = useSwapContext();

  const separatorSecondary = useForegroundColor('separatorSecondary');
  const separatorTertiary = useForegroundColor('separatorTertiary');

  const { isDarkMode } = useColorMode();

  const remoteConfig = useRemoteConfig();
  const degenModeEnabled = useExperimentalFlag(DEGEN_MODE) || remoteConfig.degen_mode;

  if (!degenModeEnabled || isSdkRoute) return null;

  return (
    <Bleed space="10px">
      <GestureHandlerButton
        onPressWorklet={() => {
          'worklet';
          if (configProgress.value !== NavigationSteps.SHOW_SETTINGS) {
            SwapNavigation.handleShowSettings();
          } else {
            SwapNavigation.handleDismissSettings();
          }
        }}
        scaleTo={0.8}
        style={{ padding: 10 }}
      >
        <Box
          alignItems="center"
          justifyContent="center"
          style={[
            styles.headerButton,
            {
              backgroundColor: isDarkMode ? separatorSecondary : opacity(separatorSecondary, 0.03),
              borderColor: isDarkMode ? separatorTertiary : opacity(separatorTertiary, 0.01),
            },
          ]}
          testID="swap-settings-button"
        >
          <IconContainer opacity={0.8} size={34}>
            <Bleed space={isDarkMode ? '12px' : undefined}>
              <TextShadow blur={6} color={globalColors.grey100} shadowOpacity={0.2} y={2}>
                <Text align="center" color={isDarkMode ? 'label' : 'labelSecondary'} size="icon 17px" weight="regular">
                  􀜊
                </Text>
              </TextShadow>
            </Bleed>
          </IconContainer>
        </Box>
      </GestureHandlerButton>
    </Bleed>
  );
}

const styles = StyleSheet.create({
  headerButton: {
    borderRadius: 18,
    borderWidth: THICK_BORDER_WIDTH,
    height: 36,
    width: 36,
  },
});
