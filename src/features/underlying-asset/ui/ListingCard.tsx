import React from 'react';

import { Box } from '@/design-system';

export const LISTING_ICON_SIZE = 40;

export function ListingFigureSeparator() {
  return <Box background="fillSecondary" borderRadius={1} height={{ custom: 10 }} width={{ custom: 1 }} />;
}
