import React from 'react';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { Box, TextIcon } from '@/design-system';
import { THICK_BORDER_WIDTH } from '@/styles/constants';

type LinkedMarketCardProps = {
  accessibilityLabel: string;
  backgroundColor: string;
  borderColor: string;
  children: React.ReactNode;
  onPress: () => void;
};

/** The card that opens a market linked to the current one: a perp's spot token, or a token's perp */
export function LinkedMarketCard({ accessibilityLabel, backgroundColor, borderColor, children, onPress }: LinkedMarketCardProps) {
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
        <Box flexGrow={1} flexShrink={1}>
          {children}
        </Box>
        <TextIcon color="labelQuaternary" containerSize={12} size="icon 13px" weight="heavy">
          {'􀆊'}
        </TextIcon>
      </Box>
    </ButtonPressAnimation>
  );
}
