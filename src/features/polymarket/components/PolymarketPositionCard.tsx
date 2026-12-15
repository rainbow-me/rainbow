import { memo, useCallback, useMemo } from 'react';
import { Platform, StyleSheet, type GestureResponderEvent } from 'react-native';

import ConditionalWrap from 'conditional-wrap';
import { LinearGradient } from 'expo-linear-gradient';

import { getColorValueForThemeWorklet } from '@/__swaps__/utils/swaps';
import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { GradientBorderView } from '@/components/gradient-border/GradientBorderView';
import ImgixImage from '@/components/images/ImgixImage';
import { LiveTokenText } from '@/components/live-token-text/LiveTokenText';
import { useLiveTokenValue } from '@/components/live-token-text/useLiveTokenValue';
import { Bleed, Box, globalColors, Separator, Text, useColorMode } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { formatUsd } from '@/features/currency/utils/formatUsd';
import { CheckOrXBadge } from '@/features/polymarket/components/CheckOrXBadge';
import { InnerShadow } from '@/features/polymarket/components/InnerShadow';
import { OutcomeBadge } from '@/features/polymarket/components/OutcomeBadge';
import { WinOrLossBadge } from '@/features/polymarket/components/WinOrLossBadge';
import { type PolymarketPosition } from '@/features/polymarket/types';
import { formatOutcomePercentage } from '@/features/polymarket/utils/formatOutcomePercentage';
import { formatPrice } from '@/features/polymarket/utils/formatPrice';
import { getPositionColors } from '@/features/polymarket/utils/getMarketColor';
import { getOutcomeDescriptions } from '@/features/polymarket/utils/getOutcomeDescriptions';
import { getPositionAction, getPositionResult, PositionAction } from '@/features/polymarket/utils/getPositionAction';
import { mulWorklet, subWorklet } from '@/framework/core/safeMath';
import { formatNumber } from '@/helpers/strings';
import { greaterThan } from '@/helpers/utilities';
import * as i18n from '@/languages';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { getPolymarketTokenId } from '@/state/liveTokens/polymarketAdapter';
import { createOpacityPalette, getSolidColorEquivalent } from '@/worklets/colors';

export const PolymarketPositionCard = memo(function PolymarketPositionCard({
  position,
  showActionButton = true,
  showEventTitle = true,
  onPress,
}: {
  position: PolymarketPosition;
  showActionButton?: boolean;
  showEventTitle?: boolean;
  onPress?: () => void;
}) {
  const { isDarkMode } = useColorMode();
  const accentColor = getColorValueForThemeWorklet(getPositionColors(position), isDarkMode);

  const accentColors = useMemo(() => {
    return createOpacityPalette(accentColor, [0, 4, 6, 12, 14, 20, 24, 70, 100]);
  }, [accentColor]);

  const buttonBackgroundColor = useMemo(
    () =>
      isDarkMode
        ? getSolidColorEquivalent({ background: accentColors.opacity70, foreground: globalColors.grey100, opacity: 0.4 })
        : accentColor,
    [accentColor, accentColors.opacity70, isDarkMode]
  );

  const event = position.market.events?.[0];
  const eventTitle = event?.title ?? '';
  const redeemable = position.redeemable;

  const action = getPositionAction(position);
  const result = getPositionResult(position);
  const isClaim = action === PositionAction.CLAIM;
  const isWin = result === 'won';
  const payout = isClaim ? position.currentValue : position.size;
  const payoutLabel = isWin ? 'won' : isClaim ? 'payout' : 'to_win';

  const actionButtonLabel = useMemo(() => i18n.t(i18n.l.predictions.position[action]), [action]);

  const onPressActionButton = useCallback(
    (e?: GestureResponderEvent) => {
      if (e && 'stopPropagation' in e) e.stopPropagation();

      if (position.redeemable) {
        Navigation.handleAction(Routes.POLYMARKET_MANAGE_POSITION_SHEET, { position });
      } else {
        Navigation.handleAction(Routes.POLYMARKET_SELL_POSITION_SHEET, { position });
      }
    },
    [position]
  );

  const priceTokenId = redeemable ? undefined : getPolymarketTokenId(position.asset, 'buy');
  const oddsTokenId = redeemable ? undefined : getPolymarketTokenId(position.asset, 'sell');

  const outcomeTitle = useMemo(() => {
    const { subtitle } = getOutcomeDescriptions({
      eventTitle,
      market: position.market,
      outcome: position.outcome,
      outcomeIndex: position.outcomeIndex,
    });
    return subtitle;
  }, [eventTitle, position.market, position.outcome, position.outcomeIndex]);

  const minTickSize = position.market.orderPriceMinTickSize;
  const formatLivePrice = useCallback((price: string | number) => formatPrice(price, minTickSize), [minTickSize]);

  const livePrice = useLiveTokenValue({
    tokenId: priceTokenId,
    fallback: formatLivePrice(position.curPrice),
    format: formatLivePrice,
  });

  const livePositionValue = useMemo(() => {
    return mulWorklet(position.size, livePrice);
  }, [position.size, livePrice]);

  const livePnl = useMemo(() => {
    return subWorklet(livePositionValue, position.initialValue);
  }, [livePositionValue, position.initialValue]);

  return (
    <ConditionalWrap condition={Platform.OS !== 'ios'} wrap={children => <Box style={styles.container}>{children}</Box>}>
      <>
        {Platform.OS !== 'ios' && showActionButton && (
          <Box style={styles.actionButtonOverlay}>
            <ButtonPressAnimation onPress={onPressActionButton} scaleTo={0.975} exclusive>
              <Box
                width="full"
                height={40}
                justifyContent="center"
                alignItems="center"
                borderWidth={isDarkMode ? 2 : StyleSheet.hairlineWidth}
                borderColor={{ custom: 'rgba(255, 255, 255, 0.08)' }}
                backgroundColor={buttonBackgroundColor}
                borderRadius={20}
              >
                <InnerShadow borderRadius={20} color={'rgba(255, 255, 255, 0.17)'} blur={6} dx={0} dy={1} />
                <Text size="17pt" weight="heavy" color={'white'}>
                  {actionButtonLabel}
                </Text>
              </Box>
            </ButtonPressAnimation>
          </Box>
        )}
        <ButtonPressAnimation onPress={onPress} scaleTo={onPress ? 0.975 : 1} exclusive>
          <GradientBorderView
            borderGradientColors={
              isDarkMode ? [accentColors.opacity6, accentColors.opacity0] : ['rgba(255, 255, 255, 1)', 'rgba(255, 255, 255, 0)']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            locations={[0, 0.94]}
            borderRadius={24}
          >
            <LinearGradient
              colors={isDarkMode ? [accentColors.opacity14, accentColors.opacity0] : ['rgba(255, 255, 255, 0.8)', 'rgba(255, 255, 255, 0)']}
              style={StyleSheet.absoluteFill}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
            />
            <Box padding={'12px'}>
              <Box gap={14}>
                {showEventTitle && event ? (
                  <GradientBorderView
                    borderGradientColors={isDarkMode ? [accentColors.opacity4, accentColors.opacity0] : ['#F0F2F5', opacity('#F0F2F5', 0)]}
                    borderRadius={12}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0.75, y: 0 }}
                  >
                    <LinearGradient
                      colors={
                        isDarkMode ? [accentColors.opacity6, accentColors.opacity0] : [opacity('#F0F2F5', 0.6), opacity('#F0F2F5', 0)]
                      }
                      style={StyleSheet.absoluteFill}
                      start={{ x: 0.29, y: 0 }}
                      end={{ x: 0.95, y: 0 }}
                    />
                    <Box flexDirection="row" alignItems="center" gap={7} paddingLeft={'8px'} paddingVertical={'6px'}>
                      <ImgixImage
                        enableFasterImage
                        resizeMode="cover"
                        size={16}
                        source={{ uri: event.icon }}
                        style={{ height: 16, width: 16, borderRadius: 4 }}
                      />
                      <Text size="15pt" weight="bold" color="labelSecondary" numberOfLines={1} style={styles.flex}>
                        {event.title}
                      </Text>
                    </Box>
                  </GradientBorderView>
                ) : null}
                <Box paddingHorizontal={'4px'} gap={12}>
                  <Box gap={12}>
                    <Box flexDirection="row" alignItems="center" justifyContent="space-between">
                      <Box flexDirection="row" gap={4}>
                        <Text size="15pt" weight="semibold" color="labelQuaternary">
                          {i18n.t(i18n.l.predictions.position.outcome)}
                        </Text>
                      </Box>
                      {result ? (
                        <Bleed bottom="16px">
                          <WinOrLossBadge isWin={isWin} height={26} borderWidth={isDarkMode ? 2 : 2 / 3} />
                        </Bleed>
                      ) : null}
                      {!redeemable ? (
                        <Text size="17pt" weight="bold" color="label">
                          {formatUsd(livePositionValue)}
                        </Text>
                      ) : null}
                    </Box>
                    <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={6} style={styles.flex}>
                      <Box flexDirection="row" alignItems="center" gap={6} flexShrink={1}>
                        {position.marketHasUniqueImage && (
                          <Bleed vertical="4px">
                            <ImgixImage
                              enableFasterImage
                              resizeMode="cover"
                              size={16}
                              source={{ uri: position.icon }}
                              style={{ height: 16, width: 16, borderRadius: 4 }}
                            />
                          </Bleed>
                        )}
                        {result ? (
                          <Bleed vertical="4px">
                            <CheckOrXBadge isWin={isWin} size={16} fontSize="icon 8px" />
                          </Bleed>
                        ) : null}
                        <Text size="17pt" weight="bold" color="label" numberOfLines={1} style={styles.flexShrink}>
                          {outcomeTitle}
                        </Text>
                        {position.market.groupItemTitle && (
                          <Bleed vertical="4px">
                            <OutcomeBadge outcome={position.outcome} outcomeIndex={position.outcomeIndex} color={accentColor} />
                          </Bleed>
                        )}
                      </Box>
                      {!redeemable && (
                        <Text
                          size="15pt"
                          weight="bold"
                          color={greaterThan(livePnl, 0) ? 'green' : 'red'}
                          align="right"
                          numberOfLines={1}
                          style={styles.flexShrink0}
                        >
                          {formatUsd(livePnl)}
                        </Text>
                      )}
                    </Box>
                  </Box>
                  <Separator color="separatorTertiary" direction="horizontal" thickness={1} />
                  <Box flexDirection="row" alignItems="center" justifyContent="space-between">
                    <Box flexDirection="row" alignItems="center" gap={3}>
                      <Text size="15pt" weight="bold" color="labelQuaternary">
                        {i18n.t(i18n.l.predictions.position.odds)}
                      </Text>
                      <LiveTokenText
                        size="15pt"
                        weight="bold"
                        color="labelSecondary"
                        tokenId={oddsTokenId}
                        format={formatOutcomePercentage}
                        fallback={formatOutcomePercentage(position.curPrice)}
                      />
                    </Box>
                    <Box flexDirection="row" alignItems="center" gap={3}>
                      <Text size="15pt" weight="bold" color="labelQuaternary">
                        {i18n.t(i18n.l.predictions.position.bet)}
                      </Text>
                      <Text size="15pt" weight="bold" color="labelSecondary">
                        {formatNumber(position.initialValue, { useOrderSuffix: true, decimals: 2, style: '$' })}
                      </Text>
                    </Box>
                    <Box flexDirection="row" alignItems="center" gap={3}>
                      <Text size="15pt" weight="bold" color="labelQuaternary">
                        {i18n.t(i18n.l.predictions.position[payoutLabel])}
                      </Text>
                      <Text size="15pt" weight="bold" color="labelSecondary">
                        {formatNumber(payout, { useOrderSuffix: true, decimals: 2, style: '$' })}
                      </Text>
                    </Box>
                  </Box>
                </Box>
                {showActionButton &&
                  (Platform.OS === 'ios' ? (
                    <ButtonPressAnimation onPress={onPressActionButton} scaleTo={0.975} exclusive>
                      <Box
                        width="full"
                        height={40}
                        justifyContent="center"
                        alignItems="center"
                        borderWidth={isDarkMode ? 2 : StyleSheet.hairlineWidth}
                        borderColor={{ custom: 'rgba(255, 255, 255, 0.08)' }}
                        backgroundColor={buttonBackgroundColor}
                        borderRadius={20}
                      >
                        <InnerShadow borderRadius={20} color={'rgba(255, 255, 255, 0.17)'} blur={6} dx={0} dy={1} />
                        <Text size="17pt" weight="heavy" color={'white'}>
                          {actionButtonLabel}
                        </Text>
                      </Box>
                    </ButtonPressAnimation>
                  ) : (
                    <Box width="full" height={40} />
                  ))}
              </Box>
            </Box>
          </GradientBorderView>
        </ButtonPressAnimation>
      </>
    </ConditionalWrap>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  actionButtonOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    zIndex: 1,
  },
  flex: {
    flex: 1,
  },
  flexShrink: {
    flexShrink: 1,
  },
  flexShrink0: {
    flexShrink: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
