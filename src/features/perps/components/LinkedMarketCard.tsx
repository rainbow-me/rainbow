import React, { useCallback } from 'react';

import { LiveTokenText } from '@/components/live-token-text/LiveTokenText';
import { useLiveTokenSharedValue } from '@/components/live-token-text/useLiveTokenValue';
import { Box, Text } from '@/design-system';
import { MarketPriceChange } from '@/features/discover/components/markets/cards/MarketPriceChange';
import { MarketCard } from '@/features/market/ui/components/MarketCard';
import { usePriceChangeColors } from '@/features/market/ui/hooks/usePriceChangeColors';
import { hasDisplayablePrice } from '@/features/perps/utils/hasDisplayablePrice';
import { select24hChange } from '@/state/liveTokens/selectors';

type LinkedMarketCardProps = {
  accessibilityLabel: string;
  backgroundColor: string;
  borderColor: string;
  icon: React.ReactNode;
  name: string;
  onPress: () => void;
  /** Omitted when the market has no usable price, which hides the price and 24h change */
  quote: Quote | undefined;
  ticker: string;
};

type Quote = {
  tokenId: string;
  price: { fallback: string; format: (price: string) => string };
  /** 24h change in percent units */
  change: { fallback: string };
};

function LivePrice({ price, tokenId }: Pick<Quote, 'price' | 'tokenId'>) {
  const { fallback, format } = price;
  const formatPrice = useCallback((value: string) => (hasDisplayablePrice(value) ? format(value) : fallback), [fallback, format]);

  return (
    <LiveTokenText
      align="right"
      color="label"
      fallback={fallback}
      fallbackUpdatedAt={0}
      format={formatPrice}
      numberOfLines={1}
      size="17pt"
      tokenId={tokenId}
      weight="bold"
    />
  );
}

function LivePriceChange({ change, tokenId }: Pick<Quote, 'change' | 'tokenId'>) {
  const priceChangeColors = usePriceChangeColors();
  const priceChange = useLiveTokenSharedValue({
    tokenId,
    selector: select24hChange,
    fallback: change.fallback,
    fallbackUpdatedAt: 0,
  });

  return (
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
  );
}

/** The card that opens a perp's spot token */
export function LinkedMarketCard({
  accessibilityLabel,
  backgroundColor,
  borderColor,
  icon,
  name,
  onPress,
  quote,
  ticker,
}: LinkedMarketCardProps) {
  return (
    <MarketCard
      accessibilityLabel={accessibilityLabel}
      colors={{ background: backgroundColor, border: borderColor }}
      icon={icon}
      onPress={onPress}
    >
      <Box alignItems="center" flexDirection="row" gap={8} justifyContent="space-between">
        <Text color="label" numberOfLines={1} size="17pt" style={{ flexShrink: 1 }} weight="bold">
          {name}
        </Text>
        {quote && <LivePrice price={quote.price} tokenId={quote.tokenId} />}
      </Box>
      <Box alignItems="center" flexDirection="row" gap={8} justifyContent="space-between">
        <Text color="labelTertiary" numberOfLines={1} size="15pt" style={{ flexShrink: 1 }} weight="semibold">
          {ticker}
        </Text>
        {quote && <LivePriceChange change={quote.change} tokenId={quote.tokenId} />}
      </Box>
    </MarketCard>
  );
}
