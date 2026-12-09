import React, { memo, useCallback, useEffect, useMemo } from 'react';

import Animated, { FadeIn } from 'react-native-reanimated';

import { analytics } from '@/analytics';
import { Box } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { useRemoteConfig } from '@/features/config/stores/remoteConfig';
import { HyperliquidLogo } from '@/features/perps/components/HyperliquidLogo';
import { HyperliquidTokenIcon } from '@/features/perps/components/HyperliquidTokenIcon';
import { LeverageBadge } from '@/features/perps/components/LeverageBadge';
import { LinkedMarketCard } from '@/features/perps/components/LinkedMarketCard';
import { navigateToPerpDetailScreen } from '@/features/perps/navigation/marketNavigation';
import { useHyperliquidMarketsStore } from '@/features/perps/stores/hyperliquidMarketsStore';
import { usePerpAnnotationsStore } from '@/features/perps/stores/perpAnnotationsStore';
import { type PerpMarket } from '@/features/perps/types';
import { convertStoredPerpPriceChangeToPercent, getHyperliquidTokenId } from '@/features/perps/utils';
import { formatPerpAssetPrice } from '@/features/perps/utils/formatPerpsAssetPrice';
import { hasDisplayablePrice } from '@/features/perps/utils/hasDisplayablePrice';
import * as i18n from '@/languages';
import { CollapsibleSection, LAYOUT_ANIMATION } from '@/screens/expandedAssetSheet/components/shared/CollapsibleSection';
import { SheetSeparator } from '@/screens/expandedAssetSheet/components/shared/Separator';
import { SectionId, useExpandedAssetSheetContext } from '@/screens/expandedAssetSheet/context/ExpandedAssetSheetContext';
import { selectMidPrice } from '@/state/liveTokens/selectors';

const ENTERING = FadeIn.duration(160);

const ICON_SIZE = 40;
const RING_WIDTH = 2.66;
const RING_PADDING = 4;
const RING_SIZE = ICON_SIZE + 2 * RING_PADDING;

const formatChange = (change: string) => String(convertStoredPerpPriceChangeToPercent(change));

const PerpIcon = memo(function PerpIcon({ market }: { market: PerpMarket }) {
  const { accentColors } = useExpandedAssetSheetContext();
  const badgeFill = useMemo(() => ({ background: accentColors.color, text: accentColors.textOnAccent }), [accentColors]);
  return (
    <Box height={RING_SIZE} width={RING_SIZE}>
      <Box
        alignItems="center"
        borderColor={{ custom: opacity(accentColors.color, 0.4) }}
        borderRadius={RING_SIZE / 2}
        borderWidth={RING_WIDTH}
        height={RING_SIZE}
        justifyContent="center"
        width={RING_SIZE}
      >
        <HyperliquidTokenIcon size={ICON_SIZE} symbol={market.symbol} />
      </Box>
      {/* LeverageBadge bleeds 6pt up, so this puts its top 2.66pt above the ring */}
      <Box position="absolute" style={{ left: -4.66, top: 3.34 }}>
        <LeverageBadge fill={badgeFill} leverage={market.maxLeverage} />
      </Box>
    </Box>
  );
});

const PerpCard = memo(function PerpCard({ market }: { market: PerpMarket }) {
  const { accentColors, basicAsset } = useExpandedAssetSheetContext();
  const displayName = usePerpAnnotationsStore(state => state.getData({ symbol: market.symbol })?.displayName);
  useEffect(() => {
    usePerpAnnotationsStore.getState().fetch({ symbol: market.symbol });
  }, [market.symbol]);
  const name = displayName || market.baseSymbol;
  const price = market.midPrice ?? market.price;

  const onPress = useCallback(() => {
    analytics.track(analytics.event.linkedMarketCardPressed, {
      sourceType: 'token',
      sourceAddress: basicAsset.address,
      sourceChainId: basicAsset.chainId,
      sourceSymbol: basicAsset.symbol,
      destinationType: 'perp',
      destinationMarket: market.symbol,
    });
    navigateToPerpDetailScreen(market.symbol);
  }, [basicAsset.address, basicAsset.chainId, basicAsset.symbol, market.symbol]);

  return (
    <LinkedMarketCard
      accessibilityLabel={`${i18n.t(i18n.l.expanded_state.sections.perp.title)}, ${name}`}
      backgroundColor={accentColors.surfaceSecondary}
      borderColor={accentColors.borderSecondary}
      chevronColor={accentColors.opacity24}
      icon={<PerpIcon market={market} />}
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

/** The perp market the token metadata links the token to, when the app lists it */
export const PerpSection = memo(function PerpSection() {
  const { assetMetadata } = useExpandedAssetSheetContext();
  const symbol = assetMetadata?.asset?.perpMarket?.market;
  const perpsEnabled = useRemoteConfig('perps_enabled').perps_enabled;

  if (!perpsEnabled || !symbol) return null;
  return <ListedPerpSection symbol={symbol} />;
});

/** Subscribing to the markets store fetches every market, so only sheets that can show a Perp card subscribe */
const ListedPerpSection = memo(function ListedPerpSection({ symbol }: { symbol: string }) {
  const market = useHyperliquidMarketsStore(state => state.getMarket(symbol));

  if (!market) return null;

  return (
    <Box as={Animated.View} entering={ENTERING} layout={LAYOUT_ANIMATION} gap={28}>
      <CollapsibleSection
        content={<PerpCard market={market} />}
        icon="􀠒"
        iconComponent={<HyperliquidLogo size={24} />}
        id={SectionId.PERP}
        primaryText={i18n.t(i18n.l.expanded_state.sections.perp.title)}
      />
      <SheetSeparator />
    </Box>
  );
});
