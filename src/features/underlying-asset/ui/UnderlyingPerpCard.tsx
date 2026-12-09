import React from 'react';
import { View } from 'react-native';

import { LiveTokenText } from '@/components/live-token-text/LiveTokenText';
import { PANEL_BACKGROUND_DARK, PANEL_BACKGROUND_LIGHT } from '@/components/PanelSheet/PanelSheet';
import { Box, Text, useColorMode } from '@/design-system';
import { HyperliquidLogo } from '@/features/perps/components/HyperliquidLogo';
import { HyperliquidTokenIcon } from '@/features/perps/components/HyperliquidTokenIcon';
import { LeverageBadge } from '@/features/perps/components/LeverageBadge';
import { navigateToPerpDetailScreen } from '@/features/perps/navigation/marketNavigation';
import { type PerpMarket } from '@/features/perps/types';
import { getHyperliquidTokenId } from '@/features/perps/utils';
import { formatPerpAssetPrice } from '@/features/perps/utils/formatPerpsAssetPrice';
import * as i18n from '@/languages';
import { selectMidPrice } from '@/state/liveTokens/selectors';

import { formatUsdFigure } from '../core/marketFigures';
import { LISTING_ICON_SIZE, ListingCard, ListingFigure } from './ListingCard';

const LEVERAGE_BADGE_OFFSET = -8;
const LEVERAGE_BADGE_RADIUS = 10;
/** Undoes `LeverageBadge`'s own vertical bleed, so the backing covers the whole badge */
const LEVERAGE_BADGE_BLEED = 6;

export function UnderlyingPerpCard({ market }: { market: PerpMarket }) {
  const { isDarkMode } = useColorMode();
  return (
    <ListingCard
      icon={
        <View>
          <HyperliquidTokenIcon symbol={market.symbol} size={LISTING_ICON_SIZE} />
          {/* The badge's fill is translucent, so it needs an opaque backing to sit above the icon rather than show it through */}
          <View
            style={{
              backgroundColor: isDarkMode ? PANEL_BACKGROUND_DARK : PANEL_BACKGROUND_LIGHT,
              borderRadius: LEVERAGE_BADGE_RADIUS,
              paddingVertical: LEVERAGE_BADGE_BLEED,
              position: 'absolute',
              right: LEVERAGE_BADGE_OFFSET,
              top: LEVERAGE_BADGE_OFFSET,
            }}
          >
            <LeverageBadge leverage={market.maxLeverage} />
          </View>
        </View>
      }
      onPress={() => navigateToPerpDetailScreen(market.symbol)}
    >
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={8}>
        <Text color="label" numberOfLines={1} size="17pt" weight="bold" style={{ flexShrink: 1 }}>
          {market.baseSymbol}
        </Text>
        <LiveTokenText
          align="right"
          color="label"
          fallback={formatPerpAssetPrice(market.midPrice ?? market.price)}
          fallbackUpdatedAt={0}
          format={formatPerpAssetPrice}
          selector={selectMidPrice}
          size="17pt"
          tokenId={getHyperliquidTokenId(market.symbol)}
          weight="bold"
        />
      </Box>
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={8}>
        <Box flexDirection="row" alignItems="center" gap={6}>
          <Text color="labelTertiary" size="13pt" weight="bold">
            {i18n.t(i18n.l.expanded_state.underlying_asset_sheet.hyperliquid)}
          </Text>
          <HyperliquidLogo size={16} />
        </Box>
        <ListingFigure
          label={i18n.t(i18n.l.expanded_state.underlying_asset_sheet.volume_24h)}
          value={formatUsdFigure(Number(market.volume['24h']))}
        />
      </Box>
    </ListingCard>
  );
}
