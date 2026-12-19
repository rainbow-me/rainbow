import React, { useEffect, useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';

import c from 'chroma-js';
import { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SwapAssetType } from '@/__swaps__/types/swap';
import { easing } from '@/components/animations/animationConfigs';
import { EasingGradient } from '@/components/easing-gradient/EasingGradient';
import { BuyActionButton, SwapActionButton } from '@/components/sheet';
import { Box, ColorModeProvider, Column, Columns, useColorMode } from '@/design-system';
import { globalColors, type ColorMode } from '@/design-system/color/palettes';
import type { ParsedAddressAsset } from '@/entities/tokens';
import { useRemoteConfig } from '@/features/config/stores/remoteConfig';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSolanaWalletBalance } from '@/features/solana/data/solanaWalletBalanceStore';
import { SendActionButton } from '@/features/transfer/components/SendActionButton';
import { AssetClass } from '@/graphql/__generated__/metadata';
import { isTestnetChain } from '@/handlers/web3';
import { greaterThan } from '@/helpers/utilities';
import * as i18n from '@/languages';
import { useUserAssetsStore } from '@/state/assets/userAssets';

import { useExpandedAssetSheetContext } from '../context/ExpandedAssetSheetContext';
import { useLinkedPerpSymbol } from '../hooks/useLinkedPerpSymbol';
import { useListedPerpMarket } from '../hooks/useListedPerpMarket';
import { getSheetFooterButtons } from '../utils/sheetFooterButtons';
import { TradePerpButton } from './TradePerpButton';

// 32px for the easing gradient + 48px for the buttons + 12px for the extra bottom padding away from the area inset
export const SHEET_FOOTER_HEIGHT = 32 + 48 + 12;

const BUTTON_SIZE = 48;
const BUTTON_GAP = 12;
const HORIZONTAL_PADDING = 24;
const TRADE_PERP_ENTERING = { duration: 350, easing: easing.inOut.quad };
// Matches the arrow used by the send button on the wallet screen
const SEND_ICON = '􀈟';

export function SheetFooter() {
  const { accentColors, accountAsset, assetMetadata, basicAsset: asset, isOwnedAsset, stockPerpSymbol } = useExpandedAssetSheetContext();
  const { width: windowWidth } = useWindowDimensions();
  const safeAreaInsets = useSafeAreaInsets();
  const { isDarkMode } = useColorMode();

  const linkedPerpSymbol = useLinkedPerpSymbol(stockPerpSymbol);
  const classifiedAsset = assetMetadata?.asset;
  const isTokenizedEquity = classifiedAsset ? classifiedAsset.assetClass === AssetClass.TokenizedEquity : !!stockPerpSymbol;
  // Only a tokenized stock the wallet doesn't own offers its linked perp
  const linkedPerpMarket = useListedPerpMarket(isTokenizedEquity && !isOwnedAsset ? linkedPerpSymbol : undefined);

  const { swagg_enabled, f2c_enabled } = useRemoteConfig();
  const swapEnabled = swagg_enabled && useBackendNetworksStore.getState().getSwapSupportedChainIds().includes(asset.chainId);
  const isTestnet = isTestnetChain({ chainId: asset.chainId });

  const chainsWithBalance = useUserAssetsStore(state => state.getChainsWithBalance());
  const hasSolanaBalance = useSolanaWalletBalance(balance => greaterThan(balance ?? '0', 0));
  const hasSwappableAssets = chainsWithBalance.length > 0 || hasSolanaBalance;

  const buttons = getSheetFooterButtons({
    isOwned: isOwnedAsset,
    isTransferable: asset.transferable && asset.chainId !== SOLANA_CHAIN_ID,
    isTestnet,
    swapEnabled,
    needsFunding: !hasSwappableAssets && f2c_enabled,
    hasLinkedPerp: !!linkedPerpMarket,
  });

  const hasTradePerp = buttons.includes('trade_perp');
  // Must not depend on which buttons show: the first frame after Trade Perp arrives still uses the previous render's style
  const rowWidth = windowWidth - HORIZONTAL_PADDING * 2;
  const tradePerpWidth = swapEnabled ? (rowWidth - BUTTON_GAP) / 2 : rowWidth;
  // Starts settled when the perp is known on open, so only a perp that arrives later slides in
  const tradePerpProgress = useSharedValue(hasTradePerp ? 1 : 0);

  useEffect(() => {
    tradePerpProgress.value = hasTradePerp ? withTiming(1, TRADE_PERP_ENTERING) : 0;
  }, [hasTradePerp, tradePerpProgress]);

  // The negative margin keeps the button past the right edge, and Buy fills the space it doesn't take yet
  const tradePerpStyle = useAnimatedStyle(() => ({
    marginRight: -(tradePerpWidth + BUTTON_GAP) * (1 - tradePerpProgress.value),
    opacity: tradePerpProgress.value,
  }));

  const colorMode = useMemo(() => getAccentColorMode(accentColors.color, isDarkMode), [accentColors.color, isDarkMode]);

  return (
    <Box pointerEvents="box-none" position="absolute" bottom="0px" width="full">
      <EasingGradient
        endColor={accentColors.background}
        startColor={accentColors.background}
        endOpacity={1}
        startOpacity={0}
        style={{ height: 32, width: '100%', pointerEvents: 'none' }}
      />
      <ColorModeProvider value={colorMode}>
        <Box
          paddingHorizontal={{ custom: HORIZONTAL_PADDING }}
          backgroundColor={accentColors.background}
          width="full"
          paddingBottom={{ custom: safeAreaInsets.bottom + 12 }}
        >
          <Columns space={{ custom: BUTTON_GAP }}>
            {buttons.map(button => {
              switch (button) {
                case 'buy':
                case 'buy_asset':
                  return (
                    <SwapActionButton
                      // One key for both, so Buy stays mounted and shrinks when Trade Perp arrives
                      key="buy"
                      asset={asset}
                      color={accentColors.color}
                      height={BUTTON_SIZE}
                      inputType={SwapAssetType.outputAsset}
                      label={
                        button === 'buy'
                          ? i18n.t(i18n.l.button.buy)
                          : i18n.t(i18n.l.expanded_state.asset.buy_asset, { assetSymbol: asset.symbol })
                      }
                      testID="buy"
                    />
                  );
                case 'sell':
                  return (
                    <SwapActionButton
                      key={button}
                      asset={asset}
                      color={accentColors.color}
                      height={BUTTON_SIZE}
                      inputType={SwapAssetType.inputAsset}
                      label={i18n.t(i18n.l.button.sell)}
                      testID={button}
                    />
                  );
                case 'send':
                  return (
                    <Column key={button} width="content">
                      <SendActionButton
                        asset={accountAsset as ParsedAddressAsset}
                        color={accentColors.color}
                        icon={SEND_ICON}
                        isSquare
                        size={BUTTON_SIZE}
                      />
                    </Column>
                  );
                case 'buy_eth':
                  return <BuyActionButton key={button} color={accentColors.color} size={BUTTON_SIZE} />;
                case 'trade_perp':
                  return linkedPerpMarket ? (
                    <Column key={button} style={tradePerpStyle} width="content">
                      <View style={{ width: tradePerpWidth }}>
                        <TradePerpButton color={accentColors.color} height={BUTTON_SIZE} market={linkedPerpMarket} />
                      </View>
                    </Column>
                  ) : null;
              }
            })}
          </Columns>
        </Box>
      </ColorModeProvider>
    </Box>
  );
}

export function getAccentColorMode(color: string, isDarkMode: boolean, fallbackColorMode: ColorMode = 'dark'): ColorMode {
  if (!color) return fallbackColorMode;
  try {
    const contrastWithWhite = c.contrast(color, globalColors.white100);
    if (contrastWithWhite < (isDarkMode ? 2.6 : 2)) return 'light';
    return 'dark';
  } catch (e) {
    return fallbackColorMode;
  }
}
