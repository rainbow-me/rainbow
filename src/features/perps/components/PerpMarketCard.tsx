import React, { memo, useEffect } from 'react';

import { globalColors, useColorMode } from '@/design-system';
import { getValueForColorMode } from '@/design-system/color/palettes';
import { opacity } from '@/design-system/utils/opacity';
import { MarketIcon } from '@/features/discover/components/markets/cards/MarketIcon';
import { MARKET_CARD_ICON_SLOT } from '@/features/market/ui/components/MarketCard';
import { LinkedMarketCard } from '@/features/perps/components/LinkedMarketCard';
import { useHyperliquidMarketsStore } from '@/features/perps/stores/hyperliquidMarketsStore';
import { usePerpAnnotationsStore } from '@/features/perps/stores/perpAnnotationsStore';
import { type PerpMarket } from '@/features/perps/types';
import { convertStoredPerpPriceChangeToPercent, getHyperliquidTokenId } from '@/features/perps/utils';
import { formatPerpAssetPrice } from '@/features/perps/utils/formatPerpsAssetPrice';
import { hasDisplayablePrice } from '@/features/perps/utils/hasDisplayablePrice';
import * as i18n from '@/languages';
import { selectMidPrice } from '@/state/liveTokens/selectors';

const BADGE_COLORS = {
  dark: { border: opacity(globalColors.white100, 0.24), shadowOpacity: 0.5 },
  light: { border: opacity(globalColors.grey100, 0.07), shadowOpacity: 0.25 },
};

const formatChange = (change: string) => String(convertStoredPerpPriceChangeToPercent(change));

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

/** A perp market as a `LinkedMarketCard`, shared by every screen that links to a perp */
export const PerpMarketCard = memo(function PerpMarketCard({
  accent,
  backgroundColor,
  borderColor,
  chevronColor,
  market,
  onPress,
}: {
  accent: Accent;
  backgroundColor: string;
  borderColor: string;
  chevronColor: string;
  market: PerpMarket;
  onPress: () => void;
}) {
  const displayName = usePerpAnnotationsStore(state => state.getData({ symbol: market.symbol })?.displayName);
  useEffect(() => {
    usePerpAnnotationsStore.getState().fetch({ symbol: market.symbol });
  }, [market.symbol]);
  const name = displayName || market.baseSymbol;
  const price = market.midPrice ?? market.price;

  return (
    <LinkedMarketCard
      accessibilityLabel={`${i18n.t(i18n.l.expanded_state.sections.perp.title)}, ${name}`}
      backgroundColor={backgroundColor}
      borderColor={borderColor}
      chevronColor={chevronColor}
      icon={<PerpIcon accent={accent} market={market} />}
      name={name}
      onPress={onPress}
      quote={
        hasDisplayablePrice(price)
          ? {
              tokenId: getHyperliquidTokenId(market.symbol),
              price: { fallback: formatPerpAssetPrice(price), format: formatPerpAssetPrice, selector: selectMidPrice },
              change: { fallback: formatChange(market.priceChange['24h']), format: formatChange },
            }
          : undefined
      }
    />
  );
});
