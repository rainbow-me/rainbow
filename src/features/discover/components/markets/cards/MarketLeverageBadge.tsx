import React, { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { Box, globalColors, Text } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { THICK_BORDER_WIDTH } from '@/styles/constants';

const BORDER_RADIUS = 8;
const HIGHLIGHT_COLORS = [opacity(globalColors.white100, 0.28), opacity(globalColors.white100, 0)] as const;

type MarketLeverageBadgeProps = {
  backgroundColor: string;
  borderColor: string;
  leverage: number;
  shadowColor: string;
  shadowOpacity: number;
  style?: StyleProp<ViewStyle>;
  textColor: string;
};

export const MarketLeverageBadge = memo(function MarketLeverageBadge({
  backgroundColor,
  borderColor,
  leverage,
  shadowColor,
  shadowOpacity,
  style,
  textColor,
}: MarketLeverageBadgeProps) {
  return (
    <Box
      alignItems="center"
      justifyContent="center"
      backgroundColor={backgroundColor}
      borderColor={{ custom: borderColor }}
      borderRadius={BORDER_RADIUS}
      borderWidth={THICK_BORDER_WIDTH}
      paddingHorizontal={{ custom: 5 }}
      paddingVertical={{ custom: 5 }}
      style={StyleSheet.flatten([styles.shadow, { shadowColor, shadowOpacity }, style])}
    >
      <View pointerEvents="none" style={styles.highlightClip}>
        <LinearGradient colors={HIGHLIGHT_COLORS} style={styles.highlight} />
      </View>
      <Text
        align="center"
        color={{ custom: textColor }}
        size="11pt"
        style={textColor === globalColors.white100 ? styles.lightTextShadow : styles.darkTextShadow}
        weight="heavy"
      >
        {`${leverage}x`}
      </Text>
    </Box>
  );
});

const styles = StyleSheet.create({
  darkTextShadow: {
    textShadowColor: opacity(globalColors.white100, 0.4),
    textShadowOffset: { width: 0.5, height: 0.5 },
    textShadowRadius: 0,
  },
  highlight: { height: 8 },
  highlightClip: {
    ...StyleSheet.absoluteFillObject,
    borderCurve: 'continuous',
    borderRadius: BORDER_RADIUS,
    overflow: 'hidden',
  },
  lightTextShadow: {
    textShadowColor: opacity(globalColors.grey100, 0.3),
    textShadowOffset: { width: 0.5, height: 0.5 },
    textShadowRadius: 1,
  },
  shadow: { shadowOffset: { width: 0, height: 2 }, shadowRadius: 4.5 },
});
