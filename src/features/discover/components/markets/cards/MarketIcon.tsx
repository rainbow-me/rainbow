import React, { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import ImgixImage from '@/components/images/ImgixImage';
import { Border, Text } from '@/design-system';
import { type TextSize } from '@/design-system/components/Text/Text';
import { MarketLeverageBadge } from '@/features/discover/components/markets/cards/MarketLeverageBadge';

const DEFAULT_BORDER_WIDTH = 8 / 3;
const DEFAULT_IMAGE_BORDER_GAP = 4 / 3;
const BADGE_OFFSET = 4;

type MarketIconProps = {
  accentColor: string;
  borderColor: string;
  fallbackText: string;
  fallbackTextSize: TextSize;
  iconUrl: string | undefined;
  size: number;
  imageBorderGap?: number;
  leverage: number | undefined;
  badgeBorderColor: string;
  badgeShadowColor: string;
  badgeShadowOpacity: number;
  badgeTextColor: string;
};

export const MarketIcon = memo(function MarketIcon({
  accentColor,
  borderColor,
  fallbackText,
  fallbackTextSize,
  iconUrl,
  size,
  imageBorderGap = DEFAULT_IMAGE_BORDER_GAP,
  leverage,
  badgeBorderColor,
  badgeShadowColor,
  badgeShadowOpacity,
  badgeTextColor,
}: MarketIconProps) {
  const borderWidth = DEFAULT_BORDER_WIDTH;
  const imageSize = size - borderWidth * 2 - imageBorderGap * 2;
  const containerStyle = useMemo(() => ({ height: size, width: size }), [size]);
  const imageStyle = useMemo(() => ({ borderRadius: imageSize / 2, height: imageSize, width: imageSize }), [imageSize]);

  return (
    <View style={containerStyle}>
      <Border borderColor={{ custom: borderColor }} borderRadius={size / 2} borderWidth={borderWidth} enableInLightMode />
      <View style={styles.fill}>
        {iconUrl ? (
          <ImgixImage enableFasterImage size={imageSize} source={{ uri: iconUrl }} style={imageStyle} />
        ) : (
          <Text align="center" color={{ custom: accentColor }} size={fallbackTextSize} weight="heavy">
            {fallbackText.slice(0, 1)}
          </Text>
        )}
      </View>
      {leverage !== undefined ? (
        <MarketLeverageBadge
          backgroundColor={accentColor}
          borderColor={badgeBorderColor}
          leverage={leverage}
          shadowColor={badgeShadowColor}
          shadowOpacity={badgeShadowOpacity}
          style={styles.badge}
          textColor={badgeTextColor}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    right: -BADGE_OFFSET,
    top: -BADGE_OFFSET,
    zIndex: 100,
  },
  fill: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
});
