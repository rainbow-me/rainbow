import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { Box, Text, useColorMode } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';

const DARK_FILL = opacity('#677483', 0.16);
const LIGHT_FILL = opacity('#09111F', 0.04);

/**
 * A compact, neutral badge for a qualifier beside a row label.
 */
export function InlineBadge({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  const { isDarkMode } = useColorMode();
  const fill = isDarkMode ? DARK_FILL : LIGHT_FILL;

  return (
    <Box
      style={style}
      justifyContent="center"
      alignItems="center"
      height={18}
      paddingHorizontal={{ custom: 5.5 }}
      borderRadius={10}
      backgroundColor={fill}
      borderWidth={1}
      borderColor={{ custom: fill }}
    >
      <Text align="center" numberOfLines={1} size="11pt" weight="heavy" color={isDarkMode ? { custom: '#9CA4AD' } : 'labelTertiary'}>
        {children}
      </Text>
    </Box>
  );
}
