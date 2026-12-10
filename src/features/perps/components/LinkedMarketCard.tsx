import React, { useCallback } from 'react';

import { LiveTokenText } from '@/components/live-token-text/LiveTokenText';
import { useLiveTokenSharedValue } from '@/components/live-token-text/useLiveTokenValue';
import { Box, Text } from '@/design-system';
import { MarketPriceChange } from '@/features/discover/components/markets/cards/MarketPriceChange';
import { MarketCard } from '@/features/market/ui/components/MarketCard';
import { usePriceChangeColors } from '@/features/market/ui/hooks/usePriceChangeColors';
import { hasDisplayablePrice } from '@/features/perps/utils/hasDisplayablePrice';
import { select24hChange } from '@/state/liveTokens/selectors';
import { type TokenData } from '@/state/liveTokens/types';

type LinkedMarketCardProps = {
  accessibilityLabel: string;
  backgroundColor: string;
  borderColor: string;
  chevronColor: string;
  icon: React.ReactNode;
  name: string;
  onPress: () => void;
  /** Omitted when the market has no usable price, which hides the price and 24h change */
  quote: Quote | undefined;
};

type Quote = {
  tokenId: string;
  price: { fallback: string; format: (price: string) => string; selector?: (token: TokenData) => string };
  /** 24h change in percent units; `format` converts a live `change24hPct` to them */
  change: { fallback: string; format?: (change: string) => string };
};

function LiveQuote({ change, price, tokenId }: Quote) {
  const priceChangeColors = usePriceChangeColors();
  const priceChange = useLiveTokenSharedValue({
    tokenId,
    selector: select24hChange,
    format: change.format,
    fallback: change.fallback,
    fallbackUpdatedAt: 0,
  });
  const { fallback, format } = price;
  const formatPrice = useCallback((value: string) => (hasDisplayablePrice(value) ? format(value) : fallback), [fallback, format]);

  return (
    <Box alignItems="center" flexDirection="row" gap={8}>
      <LiveTokenText
        color="labelTertiary"
        fallback={fallback}
        fallbackUpdatedAt={0}
        format={formatPrice}
        numberOfLines={1}
        selector={price.selector}
        size="15pt"
        tokenId={tokenId}
        weight="semibold"
      />
      <Box alignItems="center" flexDirection="row" gap={2}>
        <MarketPriceChange
          arrowHeight={8}
          arrowSize="icon 11px"
          arrowWidth={12}
          priceChange={priceChange}
          priceChangeColors={priceChangeColors}
          textSize="15pt"
        />
      </Box>
    </Box>
  );
}

/** The card that opens a market linked to the current one: a perp's spot token, or a token's perp */
export function LinkedMarketCard({
  accessibilityLabel,
  backgroundColor,
  borderColor,
  chevronColor,
  icon,
  name,
  onPress,
  quote,
}: LinkedMarketCardProps) {
  return (
    <MarketCard
      accessibilityLabel={accessibilityLabel}
      colors={{ background: backgroundColor, border: borderColor, chevron: chevronColor }}
      icon={icon}
      onPress={onPress}
    >
      <Text color="label" numberOfLines={1} size="17pt" weight="bold">
        {name}
      </Text>
      {quote && <LiveQuote {...quote} />}
    </MarketCard>
  );
}
