import React, { useCallback, useMemo, useRef } from 'react';

import Animated, { useAnimatedStyle, useDerivedValue, type DerivedValue } from 'react-native-reanimated';

import { analytics } from '@/analytics';
import { AnimatedNumber } from '@/components/animated-number/AnimatedNumber';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import { useLiveTokenSharedValue, useLiveTokenValue } from '@/components/live-token-text/useLiveTokenValue';
import { AnimatedText, Box, Text, TextShadow } from '@/design-system';
import { arePricesEqual } from '@/features/charts/candlestick/utils';
import { useChartType } from '@/features/charts/stores/chartsStore';
import { useCandlestickPrice } from '@/features/charts/stores/derived/useCandlestickPrice';
import { ChartType } from '@/features/charts/types';
import { convertAmountToNativeDisplayWorklet } from '@/features/currency/utils/nativeDisplay';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { type SpotPnlVariant } from '@/features/spot-pnl/core/spotPnl';
import { SpotPnlPill } from '@/features/spot-pnl/ui/SpotPnlPill';
import { greaterThanWorklet, mulWorklet } from '@/framework/core/safeMath';
import useAccountSettings from '@/hooks/useAccountSettings';
import * as i18n from '@/languages';
import { useListenerRouteGuard } from '@/state/internal/hooks/useListenerRouteGuard';
import { useStoreSharedValue } from '@/state/internal/hooks/useStoreSharedValue';
import { getSolidColorEquivalent } from '@/worklets/colors';

import { useExpandedAssetSheetContext } from '../../context/ExpandedAssetSheetContext';
import { LAYOUT_ANIMATION } from '../shared/CollapsibleSection';
import { SheetSeparator } from '../shared/Separator';

export function BalanceSection() {
  const { accentColors, accountAsset: asset, basicAsset, displayClassification, isOwnedAsset } = useExpandedAssetSheetContext();
  const { nativeCurrency } = useAccountSettings();
  const chartType = useChartType();

  const balanceAmount = asset?.balance?.amount ?? '0';
  const parsedBalanceDisplay = asset?.native?.balance?.display ?? '';
  const isSolana = basicAsset.chainId === SOLANA_CHAIN_ID;
  const tokenId = isSolana ? undefined : asset?.uniqueId;

  const liveTokenPrice = useLiveTokenSharedValue({
    tokenId,
    fallback: isSolana ? String(basicAsset.price.value ?? 0) : (asset?.native?.price?.amount ?? '0'),
    fallbackUpdatedAt: asset?.price?.changed_at ?? 0,
  });

  const liveTokenLiquidityCap = useLiveTokenValue({
    tokenId,
    fallback: '',
    selector: token => token.reliability.metadata.liquidityCap,
  });

  const [currentCandlestickPrice, candlestickPriceListener] = useStoreSharedValue(useCandlestickPrice, state => state, {
    equalityFn: arePricesEqual,
    returnListenHandle: true,
  });

  useListenerRouteGuard(candlestickPriceListener);

  // Held here rather than in the pill, which remounts when the asset becomes owned or not owned
  const hasTrackedPill = useRef(false);
  const onPillShown = useCallback(
    (variant: SpotPnlVariant) => {
      if (hasTrackedPill.current) return;
      hasTrackedPill.current = true;
      analytics.track(analytics.event.spotPnlPillShown, { tokenAddress: basicAsset.address, chainId: basicAsset.chainId, variant });
    },
    [basicAsset.address, basicAsset.chainId]
  );

  const tokenBalanceData = useDerivedValue(() => {
    // Without a live cap feed, preserve the backend valuation instead of repricing the holding.
    if (!tokenId) return { displayValue: parsedBalanceDisplay, isCapped: false, uncappedValue: parsedBalanceDisplay };

    const priceToUse =
      chartType === ChartType.Candlestick ? (currentCandlestickPrice.value?.price ?? liveTokenPrice.value) : liveTokenPrice.value;

    if (!priceToUse) {
      return { displayValue: liveTokenPrice.value, isCapped: false, uncappedValue: liveTokenPrice.value };
    }

    const balanceValue = mulWorklet(balanceAmount, priceToUse);
    const uncappedDisplay = convertAmountToNativeDisplayWorklet(balanceValue, nativeCurrency);

    if (liveTokenLiquidityCap !== '' && greaterThanWorklet(balanceValue, liveTokenLiquidityCap)) {
      return {
        displayValue: convertAmountToNativeDisplayWorklet(liveTokenLiquidityCap, nativeCurrency),
        isCapped: true,
        uncappedValue: uncappedDisplay,
      };
    }

    return { displayValue: uncappedDisplay, isCapped: false, uncappedValue: uncappedDisplay };
  });

  // TODO: must do this for the `AnimatedNumber` masking to work properly. However, this means this card will be very slightly a different color than the other cards. It's generally imperceptible, but we should use this background color for all the cards
  const backgroundColor = useMemo(
    () => getSolidColorEquivalent({ foreground: accentColors.color, background: accentColors.background, opacity: 0.06 }),
    [accentColors]
  );

  const liquidityCapDisclaimerStyle = useAnimatedStyle(() => ({
    display: tokenBalanceData.value.isCapped ? 'flex' : 'none',
  }));

  const balanceDisplayValue = useDerivedValue(() => {
    return tokenBalanceData.value.displayValue;
  });

  if (!isOwnedAsset && basicAsset.chainId === SOLANA_CHAIN_ID) return null;
  if (!isOwnedAsset) {
    return (
      <SpotPnlPill
        surfaceColor={accentColors.opacity6}
        onShown={onPillShown}
        token={{
          address: basicAsset.address,
          balance: '0',
          chainId: basicAsset.chainId,
          initialPrice: '',
          initialPriceUpdatedAt: 0,
          uniqueId: basicAsset.uniqueId,
        }}
      />
    );
  }
  if (!asset?.balance || !asset?.native?.balance) return null;

  return (
    <Box as={Animated.View} layout={LAYOUT_ANIMATION} gap={28}>
      <Box gap={12}>
        <Box
          backgroundColor={accentColors.opacity6}
          borderColor={{ custom: accentColors.opacity6 }}
          borderRadius={20}
          borderWidth={1}
          gap={12}
          padding="16px"
        >
          <Box flexDirection="row" justifyContent="space-between">
            <Text color="labelTertiary" size="15pt" weight="bold">
              {i18n.t(i18n.l.expanded_state.asset.balance)}
            </Text>
            <Text color="labelTertiary" size="15pt" weight="bold" align="right">
              {i18n.t(i18n.l.expanded_state.asset.value)}
            </Text>
          </Box>
          <Box alignItems="center" width="full" gap={8} flexDirection="row" justifyContent="flex-start">
            <RainbowCoinIcon
              size={20}
              chainId={asset.chainId}
              color={asset.color}
              icon={displayClassification?.header?.iconUrl ?? asset.icon_url}
              showBadge={false}
              symbol={asset.symbol}
            />
            <TextShadow blur={12} containerStyle={{ flex: 1 }} shadowOpacity={0.24}>
              <Text numberOfLines={1} ellipsizeMode="tail" weight="bold" size="20pt" color={'accent'}>
                {asset.balance.display}
              </Text>
            </TextShadow>
            <AnimatedNumber
              value={balanceDisplayValue}
              easingMaskColor={backgroundColor}
              color="label"
              numberOfLines={1}
              size="20pt"
              weight="heavy"
              align="right"
              tabularNumbers
            />
          </Box>
        </Box>
        <Animated.View style={liquidityCapDisclaimerStyle}>
          <Box paddingHorizontal="16px" flexDirection="row" gap={2}>
            <Text align="center" color="labelTertiary" size="13pt" weight="bold">
              {i18n.t(i18n.l.expanded_state.asset.liquidity_cap_disclaimer.value_lower_than)}
            </Text>
            <AnimatedText selector={uncappedValueSelector} align="center" color="labelTertiary" size="13pt" weight="heavy">
              {tokenBalanceData}
            </AnimatedText>
            <Text align="center" color="labelTertiary" size="13pt" weight="bold">
              {i18n.t(i18n.l.expanded_state.asset.liquidity_cap_disclaimer.due_to_low_liquidity)}
            </Text>
          </Box>
        </Animated.View>
        {basicAsset.chainId !== SOLANA_CHAIN_ID && (
          <SpotPnlPill
            surfaceColor={accentColors.opacity6}
            onShown={onPillShown}
            token={{
              address: asset.address,
              balance: balanceAmount,
              chainId: asset.chainId,
              initialPrice: asset.native.price?.amount ?? '',
              initialPriceUpdatedAt: asset.price?.changed_at ?? 0,
              uniqueId: asset.uniqueId,
            }}
          />
        )}
      </Box>
      <SheetSeparator />
    </Box>
  );
}

function uncappedValueSelector(
  tokenBalanceData: DerivedValue<{
    uncappedValue: string;
    isCapped: boolean;
    displayValue: string;
  }>
) {
  'worklet';
  return tokenBalanceData.value.uncappedValue;
}
