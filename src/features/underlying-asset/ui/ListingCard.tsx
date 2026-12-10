import React, { type ReactNode } from 'react';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { ShimmerAnimation } from '@/components/animations/ShimmerAnimation';
import { Box, Text, useBackgroundColor, useColorMode } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { MARKET_CARD_ICON_SLOT } from '@/features/perps/components/LinkedMarketCard';
import { THICK_BORDER_WIDTH } from '@/styles/constants';

export const LISTING_ICON_SIZE = 40;
const CARD_BORDER_RADIUS = 24;
const CARD_PADDING_VERTICAL = 12;
const CARD_ROW_GAP = 12;
/** Matches a loaded card, border included, so cards replace skeletons without shifting the list */
export const SKELETON_HEIGHT = CARD_PADDING_VERTICAL * 2 + MARKET_CARD_ICON_SLOT + THICK_BORDER_WIDTH * 2;

export function ListingCard({ children, icon, onPress }: { children: ReactNode; icon: ReactNode; onPress: () => void }) {
  return (
    <ButtonPressAnimation onPress={onPress} scaleTo={0.96}>
      <Box
        background="fillQuaternary"
        borderColor="separatorSecondary"
        borderRadius={CARD_BORDER_RADIUS}
        borderWidth={THICK_BORDER_WIDTH}
        flexDirection="row"
        alignItems="center"
        gap={12}
        paddingLeft="12px"
        paddingRight="16px"
        paddingVertical={{ custom: CARD_PADDING_VERTICAL }}
      >
        <Box alignItems="center" height={MARKET_CARD_ICON_SLOT} justifyContent="center" width={MARKET_CARD_ICON_SLOT}>
          {icon}
        </Box>
        <Box flexGrow={1} flexShrink={1} gap={CARD_ROW_GAP}>
          {children}
        </Box>
      </Box>
    </ButtonPressAnimation>
  );
}

export function ListingCardSkeleton() {
  const { isDarkMode } = useColorMode();
  const fillTertiary = useBackgroundColor('fillTertiary');
  const shimmerColor = opacity(fillTertiary, isDarkMode ? 0.025 : 0.06);
  return (
    <Box
      background="fillQuaternary"
      borderRadius={CARD_BORDER_RADIUS}
      height={{ custom: SKELETON_HEIGHT }}
      width="full"
      style={{ overflow: 'hidden' }}
    >
      <ShimmerAnimation color={shimmerColor} gradientColor={shimmerColor} />
    </Box>
  );
}

/** A `label value` pair on a card's second row, e.g. "TVL $5.7M" */
export function ListingFigure({ label, value }: { label: string; value: string }) {
  return (
    <Box flexDirection="row" alignItems="center" flexShrink={1} gap={4}>
      <Text color="labelQuaternary" numberOfLines={1} size="13pt" weight="bold">
        {label}
      </Text>
      <Text color="labelTertiary" numberOfLines={1} size="13pt" style={{ flexShrink: 1 }} weight="heavy">
        {value}
      </Text>
    </Box>
  );
}

export function ListingFigureSeparator() {
  return <Box background="fillSecondary" borderRadius={1} height={{ custom: 10 }} width={{ custom: 1 }} />;
}
