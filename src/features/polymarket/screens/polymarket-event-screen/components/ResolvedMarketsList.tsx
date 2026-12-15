import { memo } from 'react';

import { getColorValueForThemeWorklet } from '@/__swaps__/utils/swaps';
import { Box, useColorMode } from '@/design-system';
import { ResolvedMarketRow } from '@/features/polymarket/screens/polymarket-event-screen/components/ResolvedMarketRow';
import { type PolymarketMarket } from '@/features/polymarket/types/polymarket-event';

export const ResolvedMarketsList = memo(function ResolvedMarketsList({
  markets,
  showMarketImages,
}: {
  markets: PolymarketMarket[];
  showMarketImages: boolean;
}) {
  const { isDarkMode } = useColorMode();

  return (
    <Box gap={8}>
      {markets.map(market => (
        <ResolvedMarketRow
          key={market.id}
          accentColor={getColorValueForThemeWorklet(market.color, isDarkMode)}
          icon={showMarketImages ? market.icon : undefined}
          title={market.groupItemTitle}
          volume={market.volume}
          payout={Number(market.outcomePrices[0])}
        />
      ))}
    </Box>
  );
});
