import React, { memo, useMemo } from 'react';

import Animated, { FadeIn, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';

import { SPRING_CONFIGS } from '@/components/animations/animationConfigs';
import { ShimmerAnimation } from '@/components/animations/ShimmerAnimation';
import { GestureHandlerButton } from '@/components/buttons/GestureHandlerButton';
import { useLiveTokenValue } from '@/components/live-token-text/useLiveTokenValue';
import { AnimatedText, Box, Text, TextIcon, TextShadow, useBackgroundColor, useColorMode } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { bigNumberFormat } from '@/helpers/bigNumberFormat';
import { abbreviateNumber } from '@/helpers/utilities';
import * as i18n from '@/languages';
import { useExpandedAssetSheetContext } from '@/screens/expandedAssetSheet/context/ExpandedAssetSheetContext';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { formatDate } from '@/utils/formatDate';

import { Row } from '../../shared/Row';
import { CreatorInfoRow } from '../shared/CreatorInfoRow';

const DEFAULT_VISIBLE_ITEM_COUNT = 3;
const INFO_HIT_SLOP = 14;
const LAYOUT_ANIMATION = FadeIn.duration(160);

const SkeletonRow = ({ width, height }: { width: number; height: number }) => {
  const { isDarkMode } = useColorMode();
  const { accentColors } = useExpandedAssetSheetContext();
  const fillTertiary = useBackgroundColor('fillTertiary');
  const shimmerColor = opacity(fillTertiary, isDarkMode ? 0.025 : 0.06);

  return (
    <Box
      backgroundColor={accentColors.surfaceSecondary}
      height={{ custom: height }}
      width={{ custom: width }}
      borderRadius={18}
      style={{ overflow: 'hidden' }}
    >
      <ShimmerAnimation color={shimmerColor} gradientColor={shimmerColor} />
    </Box>
  );
};

export function AssetInfoItem({
  accentColor,
  title,
  value,
  icon,
  highlighted,
  valueIcon,
  info,
  onValuePress,
  truncateValue = false,
}: {
  accentColor: string;
  title: string;
  value: string;
  icon: string;
  highlighted: boolean;
  valueIcon?: React.ReactNode;
  info?: { onPress: () => void; accessibilityLabel: string };
  onValuePress?: () => void;
  /** Keep the title whole and cut the value instead */
  truncateValue?: boolean;
}) {
  const { isDarkMode } = useColorMode();
  /** The info sheet opens from the value and its ⓘ together */
  const onPress = onValuePress ?? info?.onPress;
  const isTappable = !!onPress;
  const valueContent = (
    <Box alignItems="center" flexDirection="row" flexShrink={truncateValue ? 1 : undefined} gap={6}>
      {valueIcon}
      <Box flexShrink={truncateValue ? 1 : undefined}>
        <TextShadow blur={12} disabled={!isTappable} shadowOpacity={0.24}>
          <Text
            // A cut value leaves spare width beside its ellipsis, which belongs at the end, not between the logo and the text
            align={truncateValue ? 'left' : 'right'}
            // Only tappable values take the accent
            color={isTappable ? { custom: accentColor } : 'label'}
            ellipsizeMode="tail"
            numberOfLines={truncateValue ? 1 : undefined}
            weight="semibold"
            size="17pt"
          >
            {value}
          </Text>
        </TextShadow>
      </Box>
    </Box>
  );
  return (
    <Row highlighted={highlighted}>
      <Box width="full">
        <Animated.View style={{ width: '100%', flexDirection: 'row', gap: 12, alignItems: 'center' }} entering={LAYOUT_ANIMATION}>
          <TextIcon color="labelSecondary" containerSize={20} size="icon 15px" weight="medium">
            {icon}
          </TextIcon>
          <Text
            style={truncateValue ? { flexGrow: 1 } : { flex: 1 }}
            numberOfLines={1}
            ellipsizeMode="tail"
            color="labelSecondary"
            weight="medium"
            size="17pt"
          >
            {title}
          </Text>
          <Box flexDirection="row" flexShrink={truncateValue ? 1 : undefined} alignItems="center" gap={4}>
            {onPress ? (
              // Android's ButtonPressAnimation is a native view that doesn't shrink, so a long value would overflow the row
              <GestureHandlerButton
                // Without a label the ⓘ glyph is read as part of the value
                accessibilityLabel={info?.accessibilityLabel ?? value}
                hitSlop={INFO_HIT_SLOP}
                onPressJS={onPress}
                scaleTo={0.9}
                style={{ flexShrink: truncateValue ? 1 : undefined }}
              >
                <Box alignItems="center" flexDirection="row" flexShrink={truncateValue ? 1 : undefined} gap={4}>
                  {valueContent}
                  {isTappable && (
                    <Box paddingLeft="2px">
                      <TextIcon
                        color={{ custom: isDarkMode ? opacity(accentColor, 0.56) : accentColor }}
                        containerSize={16}
                        size="icon 13px"
                        weight="semibold"
                      >
                        {'􀅴'}
                      </TextIcon>
                    </Box>
                  )}
                </Box>
              </GestureHandlerButton>
            ) : (
              valueContent
            )}
          </Box>
        </Animated.View>
      </Box>
    </Row>
  );
}

const CreatedBySection = memo(function CreatedBySection() {
  const { assetMetadata: metadata } = useExpandedAssetSheetContext();
  const creatorAddress = metadata?.rainbowTokenDetails?.onchainData?.creatorAddress;

  if (!creatorAddress) return null;

  return <CreatorInfoRow address={creatorAddress} icon="􀫸" label={i18n.t(i18n.l.expanded_state.sections.market_stats.created_by)} />;
});

export function AssetInfoList() {
  const nativeCurrency = userAssetsStoreManager(state => state.currency);
  const { accentColors, assetMetadata: metadata, basicAsset: asset, isLoadingMetadata } = useExpandedAssetSheetContext();

  const isExpanded = useSharedValue(true);

  const moreText = i18n.t(i18n.l.button.more);
  const lessText = i18n.t(i18n.l.button.less);

  const expandedText = useDerivedValue(() => {
    return isExpanded.value ? lessText : moreText;
  });

  const expandedTextIcon = useDerivedValue(() => {
    return isExpanded.value ? ('􀆇' as string) : ('􀆈' as string);
  });

  const expandedItemsContainerStyle = useAnimatedStyle(() => {
    return {
      display: isExpanded.value ? 'flex' : 'none',
      opacity: withSpring(isExpanded.value ? 1 : 0, SPRING_CONFIGS.snappierSpringConfig),
      gap: 4,
    };
  });

  const tokenId = asset.uniqueId;

  const liveTokenMarketCap = useLiveTokenValue({
    tokenId,
    fallback: String(metadata?.marketCap ?? 0),
    fallbackUpdatedAt: 0,
    selector: state => state.marketData.circulatingMarketCap,
  });

  const hasCreatedBySection = useMemo(() => {
    return Boolean(metadata?.rainbowTokenDetails?.onchainData?.creatorAddress);
  }, [metadata]);

  const assetInfoItems = useMemo(() => {
    const items: { title: string; value: string; icon: string }[] = [];

    if (!metadata) return items;

    if (metadata.marketCap) {
      items.push({
        title: i18n.t(i18n.l.expanded_state.sections.market_stats.market_cap),
        value: bigNumberFormat(liveTokenMarketCap, nativeCurrency, true),
        icon: '􁎢',
      });
    }
    if (metadata.volume1d) {
      items.push({
        title: i18n.t(i18n.l.expanded_state.sections.market_stats.volume_24_hours),
        value: bigNumberFormat(metadata.volume1d, nativeCurrency, true),
        icon: '􀣉',
      });
    }
    if (asset.creationDate) {
      items.push({
        title: i18n.t(i18n.l.expanded_state.sections.market_stats.created),
        value: formatDate(asset.creationDate, 'minutes'),
        icon: '􁖩',
      });
    }
    // TODO: will fully diluted valuation be available? If not, should we calculate it?
    if (metadata.fullyDilutedValuation) {
      items.push({
        title: i18n.t(i18n.l.expanded_state.sections.market_stats.fully_diluted_valuation),
        value: bigNumberFormat(metadata.fullyDilutedValuation, nativeCurrency, true),
        icon: '􀑀',
      });
    }
    // BLOCKED: Do not currently have rank data
    // if (metadata.rank) {
    //   items.push({
    //     title: i18n.t(i18n.l.expanded_state.sections.market_stats.rank),
    //     value: `#${metadata.rank}`,
    //     icon: '􀄯',
    //   });
    // }
    if (metadata.circulatingSupply) {
      items.push({
        title: i18n.t(i18n.l.expanded_state.sections.market_stats.circulating_supply),
        value: abbreviateNumber(metadata.circulatingSupply),
        icon: '􂣽',
      });
    }
    if (metadata.totalSupply) {
      items.push({
        title: i18n.t(i18n.l.expanded_state.sections.market_stats.max_supply),
        value: abbreviateNumber(metadata.totalSupply),
        icon: '􀅃',
      });
    }

    return items;
  }, [metadata, asset, nativeCurrency, liveTokenMarketCap]);

  const ITEMS_COUNT = hasCreatedBySection ? DEFAULT_VISIBLE_ITEM_COUNT - 1 : DEFAULT_VISIBLE_ITEM_COUNT;

  const isExpansionRowHighlighted = useDerivedValue(() => {
    const lastVisibleIndex = isExpanded.value ? assetInfoItems.length : ITEMS_COUNT;
    return hasCreatedBySection ? lastVisibleIndex % 2 !== 0 : lastVisibleIndex % 2 === 0;
  });

  return (
    <Box>
      {assetInfoItems.length === 0 && !isLoadingMetadata && (
        <Box justifyContent="center" alignItems="center" paddingVertical="24px" style={{ opacity: 0.8 }}>
          <Text align="center" color="labelQuaternary" size="17pt" weight="heavy">
            {i18n.t(i18n.l.expanded_state.asset.no_data_available)}
          </Text>
        </Box>
      )}
      {assetInfoItems.length === 0 && isLoadingMetadata && (
        <Box gap={4}>
          {Array.from({ length: DEFAULT_VISIBLE_ITEM_COUNT }).map((_, index) => (
            <Row highlighted={index % 2 === 0} key={index}>
              <SkeletonRow width={120} height={20} />
              <SkeletonRow width={50} height={20} />
            </Row>
          ))}
        </Box>
      )}
      {assetInfoItems.length > 0 && (
        <Box gap={4}>
          {hasCreatedBySection && <CreatedBySection />}
          {assetInfoItems.slice(0, ITEMS_COUNT).map((item, index) => (
            <AssetInfoItem
              key={item.title}
              accentColor={accentColors.color}
              title={item.title}
              value={item.value}
              icon={item.icon}
              highlighted={hasCreatedBySection ? index % 2 !== 0 : index % 2 === 0}
            />
          ))}
          <Animated.View style={expandedItemsContainerStyle}>
            {assetInfoItems.slice(ITEMS_COUNT).map(item => {
              const index = assetInfoItems.indexOf(item);
              return (
                <AssetInfoItem
                  key={item.title}
                  accentColor={accentColors.color}
                  title={item.title}
                  value={item.value}
                  icon={item.icon}
                  highlighted={(hasCreatedBySection ? index + 1 : index) % 2 === 0}
                />
              );
            })}
          </Animated.View>
        </Box>
      )}
      {assetInfoItems.length > ITEMS_COUNT && (
        <GestureHandlerButton
          scaleTo={0.96}
          hapticTrigger="tap-end"
          style={{ marginTop: 4 }}
          onPressWorklet={() => {
            'worklet';
            isExpanded.value = !isExpanded.value;
          }}
        >
          <Row highlighted={isExpansionRowHighlighted}>
            <Box width="full" flexDirection="row" alignItems="center" gap={12}>
              <Box
                width={{ custom: 20 }}
                height={{ custom: 20 }}
                borderRadius={40}
                style={{ backgroundColor: accentColors.border }}
                borderWidth={1.33}
                borderColor={{ custom: accentColors.opacity4 }}
                alignItems="center"
                justifyContent="center"
              >
                <AnimatedText weight="black" align="center" size="icon 10px" color={{ custom: accentColors.color }}>
                  {expandedTextIcon}
                </AnimatedText>
              </Box>
              <TextShadow blur={12} shadowOpacity={0.24}>
                <AnimatedText weight="semibold" size="17pt" align="center" color={{ custom: accentColors.color }}>
                  {expandedText}
                </AnimatedText>
              </TextShadow>
            </Box>
          </Row>
        </GestureHandlerButton>
      )}
    </Box>
  );
}
