import React from 'react';

import { Box, Text } from '@/design-system';

/** A `label value` pair on a card's second row, e.g. "TVL $5.7M" */
export function ListingFigure({ label, value }: { label: string; value: string }) {
  return (
    <Box flexDirection="row" alignItems="center" flexShrink={1} gap={4}>
      <Text color="labelQuaternary" numberOfLines={1} size="13pt" weight="bold">
        {label}
      </Text>
      <Text color="labelSecondary" numberOfLines={1} size="13pt" style={{ flexShrink: 1 }} weight="bold">
        {value}
      </Text>
    </Box>
  );
}
