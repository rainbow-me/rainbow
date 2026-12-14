import React, { type ReactNode } from 'react';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { ShimmerAnimation } from '@/components/animations/ShimmerAnimation';
import { Box, TextIcon, useBackgroundColor, useColorMode } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { THICK_BORDER_WIDTH } from '@/styles/constants';

/** Every market card reserves this square for its icon, so icons and text line up across cards */
export const MARKET_CARD_ICON_SLOT = 48;
const CARD_BORDER_RADIUS = 24;
const CARD_PADDING_VERTICAL = 12;
/** Matches a loaded card, whose border is drawn over it and takes no layout space, so cards replace skeletons without shifting the list */
export const MARKET_CARD_SKELETON_HEIGHT = CARD_PADDING_VERTICAL * 2 + MARKET_CARD_ICON_SLOT;

/** Omitted, the card takes the neutral fill and border; the chevron shows only when its color is given */
type MarketCardColors = { background: string; border: string; chevron?: string };

/** A tappable market (a token, a perp, an issuer's listing): icon, content rows, and an optional chevron */
export function MarketCard({
  accessibilityLabel,
  children,
  colors,
  icon,
  onPress,
}: {
  accessibilityLabel?: string;
  children: ReactNode;
  colors?: MarketCardColors;
  icon: ReactNode;
  onPress: () => void;
}) {
  return (
    <ButtonPressAnimation onPress={onPress} scaleTo={0.96}>
      <Box
        accessible={!!accessibilityLabel}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole={accessibilityLabel ? 'button' : undefined}
        alignItems="center"
        background={colors ? undefined : 'fillQuaternary'}
        borderColor={colors ? { custom: colors.border } : 'separatorSecondary'}
        borderRadius={CARD_BORDER_RADIUS}
        borderWidth={THICK_BORDER_WIDTH}
        flexDirection="row"
        gap={12}
        paddingLeft="12px"
        paddingRight="16px"
        paddingVertical={{ custom: CARD_PADDING_VERTICAL }}
        style={colors ? { backgroundColor: colors.background } : undefined}
      >
        <Box alignItems="center" height={MARKET_CARD_ICON_SLOT} justifyContent="center" width={MARKET_CARD_ICON_SLOT}>
          {icon}
        </Box>
        <Box flexGrow={1} flexShrink={1} gap={12}>
          {children}
        </Box>
        {colors?.chevron && (
          <TextIcon color={{ custom: colors.chevron }} containerSize={12} size="icon 13px" weight="heavy">
            {'􀆊'}
          </TextIcon>
        )}
      </Box>
    </ButtonPressAnimation>
  );
}

export function MarketCardSkeleton() {
  const { isDarkMode } = useColorMode();
  const fillTertiary = useBackgroundColor('fillTertiary');
  const shimmerColor = opacity(fillTertiary, isDarkMode ? 0.025 : 0.06);
  return (
    <Box
      background="fillQuaternary"
      borderRadius={CARD_BORDER_RADIUS}
      height={{ custom: MARKET_CARD_SKELETON_HEIGHT }}
      width="full"
      style={{ overflow: 'hidden' }}
    >
      <ShimmerAnimation color={shimmerColor} gradientColor={shimmerColor} />
    </Box>
  );
}
