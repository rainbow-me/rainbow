import React, { memo, useCallback } from 'react';
import { StyleSheet } from 'react-native';

import { Easing, runOnJS, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { triggerHaptics } from 'react-native-turbo-haptics';

import { NavigationSteps } from '@/__swaps__/screens/Swap/hooks/useSwapNavigation';
import { useSwapContext } from '@/__swaps__/screens/Swap/providers/swap-context';
import { SPRING_CONFIGS } from '@/components/animations/animationConfigs';
import { Box, globalColors } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { RNBW_REWARDS } from '@/features/config/constants/experimental';
import { useExperimentalFlag } from '@/features/config/hooks/experimentalHooks';
import { useRemoteConfig } from '@/features/config/stores/remoteConfig';
import { SmartWalletActivationCallout } from '@/features/delegation/components/SmartWalletActivationCallout';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { convertRawAmountToDecimalFormat, truncateToDecimalsWithThreshold } from '@/helpers/utilities';
import { useSharedValueState } from '@/hooks/reanimated/useSharedValueState';
import * as i18n from '@/languages';
import { logger, RainbowError } from '@/logger';
import { useNavigation } from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useSwapsStore } from '@/state/swaps/swapsStore';
import { getIsHardwareWallet, useAccountAddress } from '@/state/wallets/walletsStore';
import { THICK_BORDER_WIDTH } from '@/styles/constants';

import { GasButton } from './GasButton';
import { GasPanel } from './GasPanel';
import { ReviewPanel } from './ReviewPanel';
import { SdkSwapGasFee } from './SdkSwapGasFee';
import { SettingsPanel } from './SettingsPanel';
import { SwapActionButton } from './SwapActionButton';
import { SwapActionRow, SwapBottomPanelFrame } from './SwapBottomPanelFrame';

const HOLD_TO_SWAP_DURATION_MS = 400;

export function SwapBottomPanel() {
  const {
    isSdkRoute,
    SwapNavigation,
    configProgress,
    confirmButtonIconStyle,
    confirmButtonProps,
    internalSelectedOutputAsset,
    quoteFetchingInterval,
  } = useSwapContext();

  const { rnbw_rewards_enabled } = useRemoteConfig('rnbw_rewards_enabled');
  const rnbwRewardsEnabled = useExperimentalFlag(RNBW_REWARDS) || rnbw_rewards_enabled;

  const isRewardEligible = useSwapsStore(state => state.rewardsEstimate?.eligible === true);
  const rewardsEstimate = useSwapsStore(state => state.rewardsEstimate);
  const showRewards = !isSdkRoute && rnbwRewardsEnabled && isRewardEligible && confirmButtonProps.value.type === 'hold';

  const holdProgress = useSharedValue(0);

  const icon = useDerivedValue(() => confirmButtonProps.value.icon);
  const label = useDerivedValue(() => confirmButtonProps.value.label);
  const disabled = useDerivedValue(() => confirmButtonProps.value.disabled);
  const opacity = useDerivedValue(() => confirmButtonProps.value.opacity);
  const type = useDerivedValue(() => confirmButtonProps.value.type);

  const { navigate } = useNavigation();
  const handleHwConnectionAndSwap = useCallback(() => {
    try {
      if (!isSdkRoute && getIsHardwareWallet() && configProgress.value === NavigationSteps.SHOW_REVIEW) {
        navigate(Routes.HARDWARE_WALLET_TX_NAVIGATOR, {
          submit: SwapNavigation.handleSwapAction,
        });
      } else {
        SwapNavigation.handleSwapAction();
      }
    } catch (e) {
      logger.error(new RainbowError('[SwapBottomPanel.tsx]: handleHwConnectionAndSwap Error: '), {
        message: (e as Error).message,
      });
    }
  }, [isSdkRoute, configProgress.value, navigate, SwapNavigation]);

  const handleRewardsInfoPress = useCallback(() => {
    const rawTokenAmount = Number(rewardsEstimate?.rewardRnbw ?? 0);
    const decimals = rewardsEstimate?.decimals ?? 18;
    const tokenAmount = convertRawAmountToDecimalFormat(rawTokenAmount, decimals);
    const formattedTokenAmount = truncateToDecimalsWithThreshold({ value: tokenAmount, decimals: 1, threshold: '0.01' });
    navigate(Routes.RNBW_REWARDS_ESTIMATE_SHEET, {
      estimatedAmount: formattedTokenAmount,
    });
  }, [navigate, rewardsEstimate?.rewardRnbw, rewardsEstimate?.decimals]);

  return (
    <SwapBottomPanelFrame>
      <ReviewPanel />
      {!isSdkRoute && <SettingsPanel />}
      {!isSdkRoute && <GasPanel />}
      <SwapActionRow fee={isSdkRoute ? <SdkSwapGasFee /> : <GasButton />}>
        <Box style={{ flex: 1 }} testID="swap-bottom-action-button">
          <SwapActionButton
            asset={internalSelectedOutputAsset}
            holdProgress={holdProgress}
            icon={icon}
            iconStyle={confirmButtonIconStyle}
            label={label}
            subtitle={showRewards ? i18n.t(i18n.l.swap.actions.earning_rewards) : undefined}
            rightIcon={showRewards ? '􀅴' : undefined}
            longPressDuration={HOLD_TO_SWAP_DURATION_MS}
            disabled={disabled}
            onPressWorklet={() => {
              'worklet';
              if (type.value !== 'hold') {
                runOnJS(handleHwConnectionAndSwap)();
              }
            }}
            onLongPressEndWorklet={success => {
              'worklet';
              if (!success) {
                quoteFetchingInterval.start();
                holdProgress.value = withSpring(0, SPRING_CONFIGS.slowSpring);
              }
            }}
            onLongPressWorklet={() => {
              'worklet';
              if (type.value === 'hold') {
                triggerHaptics('notificationSuccess');
                runOnJS(handleHwConnectionAndSwap)();
              }
            }}
            onPressStartWorklet={() => {
              'worklet';
              if (type.value === 'hold') {
                quoteFetchingInterval.stop();
                holdProgress.value = 0;
                holdProgress.value = withTiming(
                  100,
                  { duration: HOLD_TO_SWAP_DURATION_MS, easing: Easing.inOut(Easing.sin) },
                  isFinished => {
                    if (isFinished) {
                      holdProgress.value = 0;
                    }
                  }
                );
              }
            }}
            opacity={opacity}
            onPressRightIconJS={showRewards ? handleRewardsInfoPress : undefined}
            scaleTo={0.9}
          />
          <DelegationCallout />
        </Box>
      </SwapActionRow>
    </SwapBottomPanelFrame>
  );
}

const DelegationCallout = memo(function DelegationCallout() {
  const address = useAccountAddress();
  const chainId = useSwapsStore(s => s.inputAsset?.chainId);
  const {
    isSdkRoute,
    sdk: { trade },
    isFetching,
    isQuoteStale,
  } = useSwapContext();
  const fetching = useSharedValueState(isFetching);
  const stale = useSharedValueState(isQuoteStale);
  if (!chainId || !isEvmChainId(chainId)) return null;
  if (isSdkRoute)
    return (
      <SmartWalletActivationCallout
        willDelegate={!!trade && trade.sourceChain === 'evm' && trade.willDelegate && !fetching && !stale}
        style={styles.smartWalletActivationCallout}
      />
    );

  return <SmartWalletActivationCallout address={address} chainId={chainId} style={styles.smartWalletActivationCallout} />;
});

export const styles = StyleSheet.create({
  reviewViewBackground: {
    margin: 12,
    flex: 1,
  },
  reviewMainBackground: {
    borderRadius: 40,
    borderColor: opacity(globalColors.darkGrey, 0.2),
    borderCurve: 'continuous',
    borderWidth: THICK_BORDER_WIDTH,
    gap: 24,
    padding: 24,
    overflow: 'hidden',
  },
  smartWalletActivationCallout: {
    bottom: -24,
    position: 'absolute',
    width: '100%',
  },
});
