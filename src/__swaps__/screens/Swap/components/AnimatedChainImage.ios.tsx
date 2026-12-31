import React, { useMemo } from 'react';
import { View } from 'react-native';

import Animated, { useAnimatedProps, useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { AnimatedFasterImage } from '@/components/AnimatedComponents/AnimatedFasterImage';
import { DEFAULT_FASTER_IMAGE_CONFIG } from '@/components/images/ImgixImage';
import { useColorMode } from '@/design-system';
import { getChainBadgeStyles } from '@/features/network/components/ChainImage';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_NETWORK_BADGE } from '@/features/solana/constants/networkAssets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { TRANSPARENT_PIXEL_BASE64 } from '@/framework/ui/utils/transparentPixelBase64';

import { useSwapContext } from '../providers/swap-context';

export function AnimatedChainImage({
  assetType,
  showMainnetBadge = false,
  size = 20,
}: {
  assetType: 'input' | 'output';
  showMainnetBadge?: boolean;
  size?: number;
}) {
  const { internalSelectedInputAsset, internalSelectedOutputAsset } = useSwapContext();
  const networkBadges = useBackendNetworksStore(state => state.getChainsBadge());

  const asset = assetType === 'input' ? internalSelectedInputAsset : internalSelectedOutputAsset;
  const solanaBadgeStyle = useAnimatedStyle(() => ({ display: asset.value?.chainId === SOLANA_CHAIN_ID ? 'flex' : 'none' }));
  const evmBadgeStyle = useAnimatedStyle(() => ({ display: asset.value?.chainId === SOLANA_CHAIN_ID ? 'none' : 'flex' }));
  const url = useDerivedValue(() => {
    const chainId = asset.value?.chainId;

    let url = 'eth';
    if (chainId !== undefined && isEvmChainId(chainId) && !(!showMainnetBadge && chainId === ChainId.mainnet)) {
      url = networkBadges[chainId];
    }
    return url;
  });

  const animatedIconSource = useAnimatedProps(() => ({
    source: {
      ...DEFAULT_FASTER_IMAGE_CONFIG,
      base64Placeholder: TRANSPARENT_PIXEL_BASE64,
      url: url.value,
    },
  }));

  const { isDarkMode } = useColorMode();
  const { containerStyle, iconStyle } = useMemo(
    () => getChainBadgeStyles({ badgeXPosition: -size / 2, badgeYPosition: 0, isDarkMode, position: 'absolute', size }),
    [isDarkMode, size]
  );

  return (
    <View style={containerStyle}>
      {/* ⚠️ TODO: This works but we should figure out how to type this correctly to avoid this error */}
      {/* @ts-expect-error: Doesn't pick up that it's getting a source prop via animatedProps */}
      <AnimatedFasterImage style={[iconStyle, evmBadgeStyle]} animatedProps={animatedIconSource} />
      <Animated.Image source={SOLANA_NETWORK_BADGE} style={[iconStyle, solanaBadgeStyle]} />
    </View>
  );
}
