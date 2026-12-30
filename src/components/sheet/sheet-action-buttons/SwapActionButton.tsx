import React, { useCallback, useMemo, useRef } from 'react';
import { View } from 'react-native';

import Animated, { FadeIn, FadeOut, LayoutAnimationConfig } from 'react-native-reanimated';

import { navigateToSwaps } from '@/__swaps__/screens/Swap/navigateToSwaps';
import { SwapAssetType } from '@/__swaps__/types/swap';
import { transformRainbowTokenToParsedSearchAsset } from '@/__swaps__/utils/assets';
import { Inline, Text, TextIcon } from '@/design-system';
import type { RainbowToken } from '@/entities/tokens';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { containsEmoji } from '@/helpers/strings';
import * as i18n from '@/languages';
import { useTheme } from '@/theme/ThemeContext';

import SheetActionButton from './SheetActionButton';

const LABEL_ENTERING = FadeIn.duration(160);
const LABEL_EXITING = FadeOut.duration(100);

type SwapActionButtonProps = {
  asset: RainbowToken<ChainId>;
  color: string;
  height?: number;
  icon?: string;
  inputType: SwapAssetType;
  textColor?: string;
  label?: string;
  /**
   * Identifies the swap entry point, e.g. the buy/sell pair on the expanded asset
   * sheet footer. Rendered by SheetActionButton as `${testID}-action-button`.
   */
  testID: string;
  weight?: string;
};

function SwapActionButton({
  asset,
  color: givenColor,
  height,
  icon,
  inputType,
  label,
  testID,
  weight = 'heavy',
  ...props
}: SwapActionButtonProps) {
  const { colors } = useTheme();

  const color = givenColor || colors.swapPurple;
  const symbolHasEmoji = useMemo(() => (label ? containsEmoji(label) : false), [label]);

  const goToSwap = useCallback(() => {
    const parsedAsset = transformRainbowTokenToParsedSearchAsset(asset);
    navigateToSwaps(inputType === SwapAssetType.inputAsset ? { inputAsset: parsedAsset } : { outputAsset: parsedAsset });
  }, [asset, inputType]);

  return (
    <SheetActionButton
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...props}
      color={color}
      newShadows
      onPress={goToSwap}
      size={height}
      testID={testID}
      weight={weight}
      truncate
    >
      {icon ? (
        <Inline alignHorizontal="center" alignVertical="center" space="10px">
          <TextIcon color="label" size="icon 18px" weight="heavy">
            {icon}
          </TextIcon>
          <Text align="center" color="label" containsEmoji={symbolHasEmoji} numberOfLines={1} size="20pt" weight="heavy">
            {label || `${i18n.t(i18n.l.button.swap)}`}
          </Text>
        </Inline>
      ) : (
        <FadingLabel containsEmoji={symbolHasEmoji} label={label || i18n.t(i18n.l.button.swap)} />
      )}
    </SheetActionButton>
  );
}

/** Crossfades when the label changes */
function FadingLabel({ containsEmoji, label }: { containsEmoji: boolean; label: string }) {
  const width = useRef(0);

  return (
    <LayoutAnimationConfig skipEntering skipExiting>
      <View
        onLayout={event => {
          width.current = event.nativeEvent.layout.width;
        }}
        // Keeps the previous label's width, so that label stays centered while it fades out
        style={{ flexShrink: 1, minWidth: width.current }}
      >
        <Animated.View key={label} entering={LABEL_ENTERING} exiting={LABEL_EXITING}>
          <Text align="center" color="label" containsEmoji={containsEmoji} numberOfLines={1} size="20pt" weight="heavy">
            {label}
          </Text>
        </Animated.View>
      </View>
    </LayoutAnimationConfig>
  );
}

export default React.memo(SwapActionButton);
