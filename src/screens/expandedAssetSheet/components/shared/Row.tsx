import React from 'react';

import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { Box, useColorMode, useForegroundColor } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { THICK_BORDER_WIDTH } from '@/styles/constants';

import { useExpandedAssetSheetContext } from '../../context/ExpandedAssetSheetContext';

interface RowProps {
  children: React.ReactNode;
  highlighted?: boolean | SharedValue<boolean>;
}

export function useHighlightedRowColors(): { background: string; border: string } {
  const { accentColors } = useExpandedAssetSheetContext();
  const { isDarkMode } = useColorMode();
  const fill = useForegroundColor('fill');
  const separator = useForegroundColor('separator');

  return {
    background: isDarkMode ? accentColors.surfaceSecondary : opacity(fill, 0.025),
    border: isDarkMode ? accentColors.borderSecondary : opacity(separator, 0.01),
  };
}

export function Row({ children, highlighted }: RowProps) {
  const { background, border } = useHighlightedRowColors();

  const containerStyle = useAnimatedStyle(() => {
    const isHighlighted = typeof highlighted === 'object' ? highlighted.value : highlighted;

    return {
      backgroundColor: isHighlighted ? background : 'transparent',
      borderColor: isHighlighted ? border : 'transparent',
    };
  });

  return (
    <Animated.View style={[{ borderWidth: THICK_BORDER_WIDTH, borderRadius: 14, height: 36 }, containerStyle]}>
      <Box height="full" alignItems="center" paddingLeft="10px" paddingRight="12px" justifyContent="space-between" flexDirection="row">
        {children}
      </Box>
    </Animated.View>
  );
}
