import React, { memo, useEffect, useMemo } from 'react';
import { PixelRatio } from 'react-native';

import { Box, useBackgroundColor } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { HyperliquidTokenIcon } from '@/features/perps/components/HyperliquidTokenIcon';
import { LeverageBadge } from '@/features/perps/components/LeverageBadge';
import { LinkedMarketCard, MARKET_CARD_ICON_SLOT } from '@/features/perps/components/LinkedMarketCard';
import { usePerpAnnotationsStore } from '@/features/perps/stores/perpAnnotationsStore';
import { type PerpMarket } from '@/features/perps/types';
import { convertStoredPerpPriceChangeToPercent, getHyperliquidTokenId } from '@/features/perps/utils';
import { formatPerpAssetPrice } from '@/features/perps/utils/formatPerpsAssetPrice';
import { hasDisplayablePrice } from '@/features/perps/utils/hasDisplayablePrice';
import * as i18n from '@/languages';
import { selectMidPrice } from '@/state/liveTokens/selectors';

const ICON_SIZE = 40;
const RING_SIZE = MARKET_CARD_ICON_SLOT;
/** Snapped to whole device pixels so the ring's edges stay crisp at every density */
const RING_WIDTH = PixelRatio.roundToNearestPixel(2.66);

const formatChange = (change: string) => String(convertStoredPerpPriceChangeToPercent(change));

type Accent = { color: string; textOnAccent: string };

const PerpIcon = memo(function PerpIcon({ accent, market }: { accent: Accent; market: PerpMarket }) {
  const badgeFill = useMemo(() => ({ background: accent.color, text: accent.textOnAccent }), [accent]);
  const placeholderColor = useBackgroundColor('fillSecondary');
  return (
    <Box height={RING_SIZE} width={RING_SIZE}>
      <Box
        alignItems="center"
        borderColor={{ custom: opacity(accent.color, 0.4) }}
        borderRadius={RING_SIZE / 2}
        borderWidth={RING_WIDTH}
        height={RING_SIZE}
        justifyContent="center"
        width={RING_SIZE}
      >
        {/* Holds the icon's shape while the image loads */}
        <Box borderRadius={ICON_SIZE / 2} height={ICON_SIZE} style={{ backgroundColor: placeholderColor }} width={ICON_SIZE}>
          <HyperliquidTokenIcon size={ICON_SIZE} symbol={market.symbol} />
        </Box>
      </Box>
      {/* LeverageBadge bleeds 6pt up, so this puts its top 2.66pt above the ring */}
      <Box position="absolute" style={{ left: -4.66, top: 3.34 }}>
        <LeverageBadge fill={badgeFill} leverage={market.maxLeverage} />
      </Box>
    </Box>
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
