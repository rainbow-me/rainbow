import React, { memo, useCallback } from 'react';

import Animated, { FadeIn } from 'react-native-reanimated';

import { analytics } from '@/analytics';
import { Box } from '@/design-system';
import { useRemoteConfig } from '@/features/config/stores/remoteConfig';
import { HyperliquidLogo } from '@/features/perps/components/HyperliquidLogo';
import { LinkedMarketCard } from '@/features/perps/components/LinkedMarketCard';
import { PerpMarketRow } from '@/features/perps/components/PerpMarketRow';
import { navigateToPerpDetailScreen } from '@/features/perps/navigation/marketNavigation';
import { useHyperliquidMarketsStore } from '@/features/perps/stores/hyperliquidMarketsStore';
import { type PerpMarket } from '@/features/perps/types';
import * as i18n from '@/languages';
import { CollapsibleSection, LAYOUT_ANIMATION } from '@/screens/expandedAssetSheet/components/shared/CollapsibleSection';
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

  return (
    <LinkedMarketCard
      accessibilityLabel={`${i18n.t(i18n.l.expanded_state.sections.perp.title)}, ${market.baseSymbol}`}
      backgroundColor={accentColors.surfaceSecondary}
      borderColor={accentColors.borderSecondary}
      onPress={onPress}
    >
      <PerpMarketRow market={market} paddingVertical={0} />
    </LinkedMarketCard>
  );
});

/** The perp market the token metadata links the token to, when the app lists it */
export const PerpSection = memo(function PerpSection() {
  const { assetMetadata } = useExpandedAssetSheetContext();
  const symbol = assetMetadata?.asset?.perpMarket?.market;
  const perpsEnabled = useRemoteConfig('perps_enabled').perps_enabled;
  const market = useHyperliquidMarketsStore(state => (symbol ? state.getMarket(symbol) : undefined));

  if (!perpsEnabled || !market) return null;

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
