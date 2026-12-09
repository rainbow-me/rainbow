import React, { memo, useMemo } from 'react';

import { ETH_COLOR_DARK, ETH_COLOR_DARK_ACCENT } from '@/__swaps__/screens/Swap/constants';
import { Bleed, Box, Text, useColorMode } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';

const FILL_BORDER = opacity('#FFFFFF', 0.24);

type LeverageBadgeProps = {
  /** A solid badge in these colors, in place of the default translucent one */
  fill?: { background: string; text: string };
  leverage: number;
};

export const LeverageBadge = memo(function LeverageBadge({ fill, leverage }: LeverageBadgeProps) {
  const { isDarkMode } = useColorMode();
  const color = useMemo(() => {
    if (isDarkMode) return opacity(ETH_COLOR_DARK, 0.16);
    return opacity('#09111F', 0.04);
  }, [isDarkMode]);

  return (
    <Bleed vertical="6px">
      <Box
        justifyContent="center"
        alignItems="center"
        height={18}
        paddingHorizontal={{ custom: 5.5 }}
        borderRadius={10}
        backgroundColor={fill?.background ?? color}
        borderWidth={1}
        borderColor={{ custom: fill ? FILL_BORDER : color }}
      >
        <Text
          align="center"
          size="11pt"
          weight="heavy"
          color={fill ? { custom: fill.text } : isDarkMode ? { custom: ETH_COLOR_DARK_ACCENT } : 'labelTertiary'}
        >
          {`${leverage}x`}
        </Text>
      </Box>
    </Bleed>
  );
});
