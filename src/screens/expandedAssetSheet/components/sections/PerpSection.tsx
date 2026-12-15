import React, { memo, useCallback, useMemo } from 'react';

import Animated, { FadeIn } from 'react-native-reanimated';

import { analytics } from '@/analytics';
import { Box } from '@/design-system';
import { useRemoteConfig } from '@/features/config/stores/remoteConfig';
import { HyperliquidLogo } from '@/features/perps/components/HyperliquidLogo';
import { PerpMarketCard } from '@/features/perps/components/PerpMarketCard';
import { navigateToPerpDetailScreen } from '@/features/perps/navigation/marketNavigation';
import { useHyperliquidMarketsStore } from '@/features/perps/stores/hyperliquidMarketsStore';
import { type PerpMarket } from '@/features/perps/types';
import * as i18n from '@/languages';
import { CollapsibleSection, LAYOUT_ANIMATION } from '@/screens/expandedAssetSheet/components/shared/CollapsibleSection';
import { useHighlightedRowColors } from '@/screens/expandedAssetSheet/components/shared/Row';
import { SheetSeparator } from '@/screens/expandedAssetSheet/components/shared/Separator';
import { SectionId, useExpandedAssetSheetContext } from '@/screens/expandedAssetSheet/context/ExpandedAssetSheetContext';

const ENTERING = FadeIn.duration(160);

const PerpCard = memo(function PerpCard({ market }: { market: PerpMarket }) {
  const { accentColors, basicAsset } = useExpandedAssetSheetContext();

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

  const { background, border } = useHighlightedRowColors();
  const colors = useMemo(() => ({ background, border }), [background, border]);

  return <PerpMarketCard accent={accentColors} colors={colors} market={market} onPress={onPress} />;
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
