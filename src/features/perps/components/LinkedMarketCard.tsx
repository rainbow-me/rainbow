import React from 'react';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { LiveTokenText } from '@/components/live-token-text/LiveTokenText';
import { useLiveTokenSharedValue } from '@/components/live-token-text/useLiveTokenValue';
import { Box, Text, TextIcon } from '@/design-system';
import { MarketPriceChange } from '@/features/discover/components/markets/cards/MarketPriceChange';
import { usePriceChangeColors } from '@/features/market/ui/hooks/usePriceChangeColors';
import { select24hChange } from '@/state/liveTokens/selectors';
import { type TokenData } from '@/state/liveTokens/types';
import { THICK_BORDER_WIDTH } from '@/styles/constants';

type LinkedMarketCardProps = {
  accessibilityLabel: string;
  backgroundColor: string;
  borderColor: string;
  chevronColor: string;
  icon: React.ReactNode;
  name: string;
  onPress: () => void;
  tokenId: string;
  price: { fallback: string; format: (price: string) => string; selector?: (token: TokenData) => string };
  /** 24h change in percent units; `format` converts a live `change24hPct` to them */
  change: { fallback: string; format?: (change: string) => string };
};

/** The card that opens a market linked to the current one: a perp's spot token, or a token's perp */
export function LinkedMarketCard({
  accessibilityLabel,
  backgroundColor,
  borderColor,
  change,
  chevronColor,
  icon,
  name,
  onPress,
  price,
  tokenId,
}: LinkedMarketCardProps) {
  const priceChangeColors = usePriceChangeColors();
  const priceChange = useLiveTokenSharedValue({
    tokenId,
    selector: select24hChange,
    format: change.format,
    fallback: change.fallback,
    fallbackUpdatedAt: 0,
  });

  return (
    <ButtonPressAnimation onPress={onPress} scaleTo={0.975}>
      <Box
        accessible
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        alignItems="center"
        borderColor={{ custom: borderColor }}
        borderRadius={22}
        borderWidth={THICK_BORDER_WIDTH}
        flexDirection="row"
        gap={12}
        paddingLeft="12px"
        paddingRight="16px"
        paddingVertical="12px"
        style={{ backgroundColor }}
      >
        {icon}
        <Box flexGrow={1} flexShrink={1} gap={12}>
          <Text color="label" numberOfLines={1} size="17pt" weight="bold">
            {name}
          </Text>
          <Box alignItems="center" flexDirection="row" gap={8}>
            <LiveTokenText
              color="labelTertiary"
              fallback={price.fallback}
              fallbackUpdatedAt={0}
              format={price.format}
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
        </Box>
        <TextIcon color={{ custom: chevronColor }} containerSize={12} size="icon 13px" weight="heavy">
          {'􀆊'}
        </TextIcon>
      </Box>
    </ButtonPressAnimation>
  );
}
