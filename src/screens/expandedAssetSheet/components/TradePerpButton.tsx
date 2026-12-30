import React, { useCallback } from 'react';

import { analytics } from '@/analytics';
import SheetActionButton from '@/components/sheet/sheet-action-buttons/SheetActionButton';
import { Text } from '@/design-system';
import { useOpenPositionPrerequisite } from '@/features/perps/hooks/useOpenPositionPrerequisite';
import { navigateToNewPositionScreen, navigateToPerpDetailScreen } from '@/features/perps/navigation/marketNavigation';
import { useHyperliquidAccountStore } from '@/features/perps/stores/hyperliquidAccountStore';
import { type PerpMarket } from '@/features/perps/types';
import { maybeNavigateToPerpsExplainSheet, navigateToPerps } from '@/features/perps/utils/navigateToPerps';
import * as i18n from '@/languages';
import { useExpandedAssetSheetContext } from '@/screens/expandedAssetSheet/context/ExpandedAssetSheetContext';
import { useOnceAccountLoaded } from '@/screens/expandedAssetSheet/hooks/useOnceAccountLoaded';
import { getTradePerpDestination } from '@/screens/expandedAssetSheet/utils/tradePerpDestination';

type TradePerpButtonProps = {
  color: string;
  height: number;
  market: PerpMarket;
};

export function TradePerpButton({ color, height, market }: TradePerpButtonProps) {
  const { basicAsset } = useExpandedAssetSheetContext();
  const prerequisite = useOpenPositionPrerequisite();
  const hasPosition = useHyperliquidAccountStore(state => !!state.getPosition(market.symbol));

  const openPerp = useCallback(() => {
    const destination = getTradePerpDestination(hasPosition, prerequisite);
    analytics.track(analytics.event.tokenTradePerpPressed, {
      sourceAddress: basicAsset.address,
      sourceChainId: basicAsset.chainId,
      sourceSymbol: basicAsset.symbol,
      destinationMarket: market.symbol,
      destination: destination.type === 'funding' ? destination.funding.type : destination.type,
    });
    switch (destination.type) {
      case 'position':
        navigateToPerpDetailScreen(market.symbol);
        return;
      case 'funding':
        maybeNavigateToPerpsExplainSheet(destination.funding.navigate);
        return;
      case 'new_position':
        navigateToNewPositionScreen(market);
        navigateToPerps();
    }
  }, [basicAsset.address, basicAsset.chainId, basicAsset.symbol, hasPosition, market, prerequisite]);
  const onPress = useOnceAccountLoaded(openPerp);

  return (
    <SheetActionButton color={color} newShadows onPress={onPress} size={height} testID="trade-perp" weight="heavy" truncate>
      <Text align="center" color="label" numberOfLines={1} size="20pt" weight="heavy">
        {i18n.t(i18n.l.expanded_state.asset.trade_perp)}
      </Text>
    </SheetActionButton>
  );
}
