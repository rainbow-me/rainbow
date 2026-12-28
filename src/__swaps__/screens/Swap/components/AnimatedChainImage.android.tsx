import React, { useMemo, useState } from 'react';
import { Image, View } from 'react-native';

import { runOnJS, useAnimatedReaction } from 'react-native-reanimated';

import { useColorMode } from '@/design-system';
import { getChainBadgeStyles } from '@/features/network/components/ChainImage';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_NETWORK_BADGE } from '@/features/solana/constants/networkAssets';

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
  const asset = assetType === 'input' ? internalSelectedInputAsset : internalSelectedOutputAsset;
  const [chainIdState, setChainIdState] = useState(() => asset.value?.chainId);
  useAnimatedReaction(
    () => asset.value?.chainId,
    (chainId, previous) => {
      if (chainId !== previous) runOnJS(setChainIdState)(chainId);
    }
  );

  const iconSource = useMemo(() => {
    if (chainIdState !== undefined && !isEvmChainId(chainIdState)) return SOLANA_NETWORK_BADGE;
    let source = { uri: '' };
    if (chainIdState !== undefined && !(!showMainnetBadge && chainIdState === ChainId.mainnet)) {
      source = { uri: useBackendNetworksStore.getState().getChainsBadge()[chainIdState] };
    } else {
      source = { uri: '' };
    }

    return source;
  }, [chainIdState, showMainnetBadge]);

  const { isDarkMode } = useColorMode();
  const { containerStyle, iconStyle } = useMemo(
    () => getChainBadgeStyles({ badgeXPosition: -size / 2, badgeYPosition: 0, isDarkMode, position: 'absolute', size }),
    [isDarkMode, size]
  );

  return (
    <View style={containerStyle}>
      <Image resizeMode="cover" source={iconSource} style={iconStyle} />
    </View>
  );
}
