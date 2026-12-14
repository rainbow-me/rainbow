import React, { memo, useCallback, useEffect } from 'react';

import { LiveTokenText } from '@/components/live-token-text/LiveTokenText';
import { Box, globalColors, Text, useColorMode } from '@/design-system';
import { getValueForColorMode } from '@/design-system/color/palettes';
import { opacity } from '@/design-system/utils/opacity';
import { MarketIcon } from '@/features/discover/components/markets/cards/MarketIcon';
import { MARKET_CARD_ICON_SLOT, MarketCard } from '@/features/market/ui/components/MarketCard';
import { HyperliquidLogo } from '@/features/perps/components/HyperliquidLogo';
import { useHyperliquidMarketsStore } from '@/features/perps/stores/hyperliquidMarketsStore';
import { usePerpAnnotationsStore } from '@/features/perps/stores/perpAnnotationsStore';
import { type PerpMarket } from '@/features/perps/types';
import { getHyperliquidTokenId } from '@/features/perps/utils';
import { formatPerpAssetPrice } from '@/features/perps/utils/formatPerpsAssetPrice';
import { hasDisplayablePrice } from '@/features/perps/utils/hasDisplayablePrice';
import { HYPERLIQUID_NAME } from '@/features/perps/utils/marketDeployers';
import { formatNumber } from '@/helpers/strings';
import * as i18n from '@/languages';
import { selectMidPrice } from '@/state/liveTokens/selectors';

const BADGE_COLORS = {
  dark: { border: opacity(globalColors.white100, 0.24), shadowOpacity: 0.5 },
  light: { border: opacity(globalColors.grey100, 0.07), shadowOpacity: 0.25 },
};

const HYPERLIQUID_LOGO_SIZE = 16;

type Accent = { color: string; textOnAccent: string };

const PerpIcon = memo(function PerpIcon({ accent, market }: { accent: Accent; market: PerpMarket }) {
  const { colorMode, isDarkMode } = useColorMode();
  const iconUrl = useHyperliquidMarketsStore(state => state.getCoinIcon(market.symbol));
  const badge = getValueForColorMode(BADGE_COLORS, colorMode);
  return (
    <MarketIcon
      accentColor={accent.color}
      badgeBorderColor={badge.border}
      badgePosition="top-left"
      badgeShadowColor={isDarkMode ? globalColors.grey100 : accent.color}
      badgeShadowOpacity={badge.shadowOpacity}
      badgeTextColor={accent.textOnAccent}
      borderColor={opacity(accent.color, 0.4)}
      fallbackText={market.baseSymbol}
      fallbackTextSize="17pt"
      iconUrl={iconUrl}
      leverage={market.maxLeverage}
      size={MARKET_CARD_ICON_SLOT}
    />
  );
});

function LivePrice({ fallback, symbol }: { fallback: string; symbol: string }) {
  const formatPrice = useCallback((value: string) => (hasDisplayablePrice(value) ? formatPerpAssetPrice(value) : fallback), [fallback]);
  return (
    <LiveTokenText
      align="right"
      color="label"
      fallback={fallback}
      fallbackUpdatedAt={0}
      format={formatPrice}
      numberOfLines={1}
      selector={selectMidPrice}
      size="17pt"
      tokenId={getHyperliquidTokenId(symbol)}
      weight="bold"
    />
  );
}

/** A perp market's card, shared by every screen that links to a perp */
export const PerpMarketCard = memo(function PerpMarketCard({
  accent,
  backgroundColor,
  borderColor,
  market,
  onPress,
}: {
  accent: Accent;
  backgroundColor: string;
  borderColor: string;
  market: PerpMarket;
  onPress: () => void;
}) {
  const displayName = usePerpAnnotationsStore(state => state.getData({ symbol: market.symbol })?.displayName);
  useEffect(() => {
    usePerpAnnotationsStore.getState().fetch({ symbol: market.symbol });
  }, [market.symbol]);
  const name = displayName || market.baseSymbol;
  const price = market.midPrice ?? market.price;
  const volume = formatNumber(market.volume['24h'], { useOrderSuffix: true, decimals: 1, style: '$' });

  return (
    <MarketCard
      accessibilityLabel={`${i18n.t(i18n.l.expanded_state.sections.perp.title)}, ${name}`}
      colors={{ background: backgroundColor, border: borderColor }}
      icon={<PerpIcon accent={accent} market={market} />}
      onPress={onPress}
    >
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={8}>
        <Text color="label" numberOfLines={1} size="17pt" style={{ flexShrink: 1 }} weight="bold">
          {name}
        </Text>
        {hasDisplayablePrice(price) && <LivePrice fallback={formatPerpAssetPrice(price)} symbol={market.symbol} />}
      </Box>
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={8}>
        <Box flexDirection="row" alignItems="center" flexShrink={1} gap={4}>
          <HyperliquidLogo size={HYPERLIQUID_LOGO_SIZE} />
          <Text color="labelTertiary" numberOfLines={1} size="13pt" style={{ flexShrink: 1 }} weight="heavy">
            {HYPERLIQUID_NAME}
          </Text>
        </Box>
        <Box flexDirection="row" alignItems="center" gap={4}>
          <Text color="labelQuaternary" numberOfLines={1} size="13pt" weight="bold">
            {i18n.t(i18n.l.expanded_state.underlying_asset_sheet.volume_24h)}
          </Text>
          <Text color="labelTertiary" numberOfLines={1} size="13pt" weight="heavy">
            {volume}
          </Text>
        </Box>
      </Box>
    </MarketCard>
  );
});
