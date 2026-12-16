import React from 'react';
import { Image } from 'react-native';

import hyperliquidLogo from '@/assets/hyperliquidLogo.png';
import { Bleed, Box } from '@/design-system';
import { HYPERLIQUID_COLORS } from '@/features/perps/constants';

const CORNER_RADIUS = { 16: 5, 20: 6, 24: 9 };
const SYMBOL_SCALE = 0.57;

export const HyperliquidLogo = ({ size = 20 }: { size?: keyof typeof CORNER_RADIUS }) => {
  const symbolSize = size * SYMBOL_SCALE;
  return (
    <Bleed vertical="8px">
      <Box
        backgroundColor={HYPERLIQUID_COLORS.darkGreen}
        borderRadius={CORNER_RADIUS[size]}
        borderWidth={1}
        borderColor={{ custom: '#1B3833' }}
        style={{ width: size, height: size }}
        justifyContent="center"
        alignItems="center"
      >
        <Image source={hyperliquidLogo} style={{ width: symbolSize, height: symbolSize }} tintColor={HYPERLIQUID_COLORS.mintGreen} />
      </Box>
    </Bleed>
  );
};
