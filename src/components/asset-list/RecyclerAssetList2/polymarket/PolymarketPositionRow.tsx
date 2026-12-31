import { memo, useCallback, useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { getColorValueForThemeWorklet } from '@/__swaps__/utils/swaps';
import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { GradientBorderView } from '@/components/gradient-border/GradientBorderView';
import ImgixImage from '@/components/images/ImgixImage';
import { useLiveTokenValue } from '@/components/live-token-text/useLiveTokenValue';
import { Bleed, Box, Text, useColorMode } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { formatUsd } from '@/features/currency/utils/formatUsd';
import { CheckOrXBadge } from '@/features/polymarket/components/CheckOrXBadge';
import { OutcomeBadge } from '@/features/polymarket/components/OutcomeBadge';
import { WinOrLossBadge } from '@/features/polymarket/components/WinOrLossBadge';
import { type PolymarketPosition } from '@/features/polymarket/types';
import { formatPrice } from '@/features/polymarket/utils/formatPrice';
import { getPositionColors } from '@/features/polymarket/utils/getMarketColor';
import { getPositionResult } from '@/features/polymarket/utils/getPositionAction';
import { getPositionTokenId } from '@/features/polymarket/utils/getPositionTokenId';
import { navigateToPolymarketEvent } from '@/features/polymarket/utils/navigateToPolymarket';
import { mulWorklet, subWorklet } from '@/framework/core/safeMath';
import { THICKER_BORDER_WIDTH } from '@/styles/constants';

export const PolymarketPositionRow = memo(function PolymarketPositionRow({ position }: { position: PolymarketPosition }) {
  const { isDarkMode } = useColorMode();
  const accentColor = getColorValueForThemeWorklet(getPositionColors(position), isDarkMode);

  const minTickSize = position.market.orderPriceMinTickSize;
  const formatLivePrice = useCallback((price: string | number) => formatPrice(price, minTickSize), [minTickSize]);

  const livePrice = useLiveTokenValue({
    tokenId: position.redeemable ? undefined : getPositionTokenId(position),
    fallback: formatLivePrice(position.curPrice),
    format: formatLivePrice,
  });

  const positionValue = useMemo(() => {
    if (position.redeemable) return String(position.currentValue);
    return mulWorklet(position.size, livePrice);
  }, [position.redeemable, position.currentValue, position.size, livePrice]);

  const displayPnl = useMemo(() => {
    if (position.redeemable) return position.cashPnl;
    return Number(subWorklet(positionValue, position.initialValue));
  }, [position.redeemable, position.cashPnl, positionValue, position.initialValue]);

  const result = getPositionResult(position);
  const isWin = result === 'won';
  const isPositivePnl = displayPnl > 0;
  const pnlColor = isPositivePnl ? 'green' : 'red';

  const event = position.market.events?.[0];
  const outcomeTitle = position.market.groupItemTitle || position.outcome;

  return (
    <ButtonPressAnimation
      onPress={() => {
        navigateToPolymarketEvent({ eventId: position.eventId, eventSlug: position.eventSlug, event });
      }}
      scaleTo={0.96}
    >
      <Box paddingHorizontal="20px">
        <GradientBorderView
          borderGradientColors={
            isDarkMode ? [opacity(accentColor, 0.06), opacity(accentColor, 0)] : [opacity('#F0F2F5', 0.8), opacity('#F0F2F5', 0)]
          }
          borderWidth={THICKER_BORDER_WIDTH}
          locations={[0, 0.94]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          borderRadius={24}
        >
          <Box height={66} paddingLeft={{ custom: 14 }} justifyContent="center">
            <LinearGradient
              colors={isDarkMode ? [opacity(accentColor, 0.14), opacity(accentColor, 0)] : [opacity('#F0F2F5', 0.6), opacity('#F0F2F5', 0)]}
              style={StyleSheet.absoluteFill}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              locations={[0, 0.94]}
            />
            <Box flexDirection="row" alignItems="center">
              <Box flexDirection="row" alignItems="center" gap={12} style={styles.flex}>
                <ImgixImage
                  resizeMode="cover"
                  size={28}
                  source={{ uri: position.icon }}
                  style={{ height: 28, width: 28, borderRadius: 9 }}
                />
                <Box gap={12} style={styles.flex}>
                  <Box flexDirection="row" alignItems="center" gap={6}>
                    <Box flexDirection="row" alignItems="center" gap={4} style={styles.flex}>
                      {result ? (
                        <Bleed vertical={'4px'}>
                          <CheckOrXBadge isWin={isWin} size={16} fontSize="icon 8px" />
                        </Bleed>
                      ) : null}
                      <Text color="label" size="15pt" weight="bold" numberOfLines={1} style={styles.flexShrink}>
                        {outcomeTitle}
                      </Text>
                      {position.market.groupItemTitle && (
                        <Bleed vertical={'4px'}>
                          <OutcomeBadge outcome={position.outcome} outcomeIndex={position.outcomeIndex} color={accentColor} />
                        </Bleed>
                      )}
                    </Box>
                    {result ? (
                      <Bleed vertical={'4px'}>
                        <WinOrLossBadge
                          isWin={isWin}
                          paddingHorizontal={5}
                          height={18}
                          fontSize="11pt"
                          borderWidth={isDarkMode ? 2 : 2 / 3}
                        />
                      </Bleed>
                    ) : null}
                  </Box>
                  <Box flexDirection="row" alignItems="center" gap={4}>
                    <Text color="labelSecondary" size="13pt" weight="semibold" numberOfLines={1} style={styles.flex}>
                      {event?.title ?? position.market.question}
                    </Text>
                  </Box>
                </Box>
              </Box>
              <Box gap={12} alignItems="flex-end" marginLeft={{ custom: 8 }}>
                <Text color="label" size="15pt" weight="bold">
                  {formatUsd(positionValue)}
                </Text>
                <Text color={pnlColor} size="13pt" weight="bold">
                  {isPositivePnl ? '+' : '-'} {formatUsd(String(Math.abs(displayPnl)))}
                </Text>
              </Box>
            </Box>
          </Box>
        </GradientBorderView>
      </Box>
    </ButtonPressAnimation>
  );
});

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  flexShrink: {
    flexShrink: 1,
  },
});
