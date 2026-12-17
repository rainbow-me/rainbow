import React, { useCallback } from 'react';
import { Platform } from 'react-native';

import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EasingGradient } from '@/components/easing-gradient/EasingGradient';
import { SlackSheet } from '@/components/sheet';
import { Box, useColorMode } from '@/design-system';
import { chartsActions } from '@/features/charts/stores/chartsStore';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import type Routes from '@/navigation/routesNames';
import { type RootStackParamList } from '@/navigation/types';

import { SheetContent } from './components/SheetContent';
import { SheetFooter } from './components/SheetFooter';
import { ExpandedAssetSheetContextProvider, useExpandedAssetSheetContext } from './context/ExpandedAssetSheetContext';

const HANDLE_COLOR = 'rgba(245, 248, 255, 0.3)';
const LIGHT_HANDLE_COLOR = 'rgba(9, 17, 31, 0.3)';

function ExpandedAssetSheetContent() {
  const { isDarkMode } = useColorMode();
  const { accentColors, basicAsset } = useExpandedAssetSheetContext();
  const safeAreaInsets = useSafeAreaInsets();

  return (
    <>
      <SlackSheet
        backgroundColor={accentColors.background}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...(Platform.OS === 'ios' ? { height: '100%' } : {})}
        scrollEnabled
        removeTopPadding
        hideHandle
        showsVerticalScrollIndicator={false}
        additionalTopPadding={false}
        scrollIndicatorInsets={{
          bottom: safeAreaInsets.bottom,
          top: safeAreaInsets.top + 32,
        }}
      >
        <SheetContent accentColor={accentColors.color} />
      </SlackSheet>
      <Box position="absolute" top="0px" left="0px" right="0px" width="full" pointerEvents="none">
        <Box backgroundColor={accentColors.background} height={safeAreaInsets.top + (Platform.OS === 'android' ? 24 : 12)} width="full">
          <Box
            height={{ custom: 5 }}
            width={{ custom: 36 }}
            borderRadius={3}
            position="absolute"
            style={{ backgroundColor: isDarkMode ? HANDLE_COLOR : LIGHT_HANDLE_COLOR, bottom: 0, alignSelf: 'center' }}
          />
        </Box>
        <EasingGradient
          endColor={accentColors.background}
          startColor={accentColors.background}
          endOpacity={0}
          startOpacity={1}
          style={{ height: 32, width: '100%', pointerEvents: 'none' }}
        />
      </Box>
      {basicAsset.chainId !== SOLANA_CHAIN_ID && <SheetFooter />}
    </>
  );
}

export function ExpandedAssetSheet() {
  const {
    params: { asset, address, chainId, hideClaimSection = false, stockPerpSymbol },
  } = useRoute<RouteProp<RootStackParamList, typeof Routes.EXPANDED_ASSET_SHEET_V2>>();

  // The charts store holds a single token, which a token or perp screen opened above this sheet replaces
  useFocusEffect(
    useCallback(() => {
      chartsActions.setToken({ address, chainId });
    }, [address, chainId])
  );

  return (
    // Keyed so new token params start fresh instead of keeping the previous token's local state
    <ExpandedAssetSheetContextProvider
      key={`${address}_${chainId}`}
      asset={asset}
      address={address}
      chainId={chainId}
      hideClaimSection={hideClaimSection}
      stockPerpSymbol={stockPerpSymbol}
    >
      <ExpandedAssetSheetContent />
    </ExpandedAssetSheetContextProvider>
  );
}
