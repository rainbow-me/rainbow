import React, { memo, useMemo } from 'react';
import { Platform } from 'react-native';

import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ETH_COLOR_DARK, ETH_COLOR_DARK_ACCENT } from '@/__swaps__/screens/Swap/constants';
import { CollapsibleSectionBase } from '@/components/collapsible/CollapsibleSectionBase';
import { EasingGradient } from '@/components/easing-gradient/EasingGradient';
import SlackSheet from '@/components/sheet/SlackSheet';
import { Chart } from '@/components/value-chart/Chart';
import { Bleed, Box, globalColors, Inline, Separator, Text, useColorMode, useForegroundColor } from '@/design-system';
import { type TextProps } from '@/design-system/components/Text/Text';
import { opacity } from '@/design-system/utils/opacity';
import { HyperliquidTokenIcon } from '@/features/perps/components/HyperliquidTokenIcon';
import { PerpsNameRow } from '@/features/perps/components/PerpsNameRow';
import { PERPS_BACKGROUND_DARK, PERPS_BACKGROUND_LIGHT } from '@/features/perps/constants';
import { PerpsAccentColorContextProvider, usePerpsAccentColorContext } from '@/features/perps/context/PerpsAccentColorContext';
import { OpenPositionSection } from '@/features/perps/screens/perp-detail-screen/OpenPositionSection';
import { TriggerOrdersSection } from '@/features/perps/screens/perp-detail-screen/TriggerOrdersSection';
import { useHyperliquidAccountStore } from '@/features/perps/stores/hyperliquidAccountStore';
import { usePerpAnnotationsStore } from '@/features/perps/stores/perpAnnotationsStore';
import { PerpPositionSide, type PerpMarket } from '@/features/perps/types';
import * as i18n from '@/languages';
import type Routes from '@/navigation/routesNames';
import { type RootStackParamList } from '@/navigation/types';
import { THICK_BORDER_WIDTH } from '@/styles/constants';

import { AboutSection } from './AboutSection';
import { HistorySection } from './HistorySection';
import { SHEET_FOOTER_HEIGHT, SheetFooter } from './SheetFooter';
import { SpotTradeSection } from './SpotTradeSection';

const NeutralPill = memo(function NeutralPill({ textColor, label }: { textColor: TextProps['color']; label: string }) {
  const { isDarkMode } = useColorMode();
  const borderColor = isDarkMode ? opacity(globalColors.white100, 0.06) : opacity('#09111F', 0.06);

  return (
    <Box
      paddingHorizontal="8px"
      height={24}
      justifyContent="center"
      alignItems="center"
      borderRadius={12}
      borderWidth={THICK_BORDER_WIDTH}
      borderColor={{ custom: borderColor }}
    >
      <Text align="center" size="13pt" color={textColor} weight="heavy">
        {label}
      </Text>
    </Box>
  );
});

export const NameAndPriceSection = memo(function NameAndPriceSection({
  symbol,
  leverage,
  side,
}: {
  symbol: string;
  leverage?: number;
  side?: PerpPositionSide;
}) {
  const name = usePerpAnnotationsStore(state => state.getAnnotation()?.displayName);
  const isNameLoading = usePerpAnnotationsStore(state => state.getStatus('isInitialLoad'));
  const { isDarkMode } = useColorMode();
  const green = useForegroundColor('green');
  const red = useForegroundColor('red');

  const sideColor = useMemo(() => {
    return side === PerpPositionSide.LONG ? green : red;
  }, [side, green, red]);

  const sideBackgroundColor = useMemo(() => {
    return opacity(sideColor, 0.16);
  }, [sideColor]);

  return (
    <Box gap={20}>
      <HyperliquidTokenIcon size={44} symbol={symbol} />

      <Box flexDirection="row" flexWrap="wrap" alignItems="center" style={{ columnGap: 8, rowGap: 16 }}>
        <Box flexDirection="row" flexWrap="wrap" flexShrink={1} alignItems="flex-end" gap={8}>
          <PerpsNameRow
            symbol={symbol}
            name={name}
            isLoading={isNameLoading}
            nameColor={isDarkMode ? { custom: ETH_COLOR_DARK_ACCENT } : 'labelSecondary'}
            nameSize="22pt"
            nameShadow
            suffixSize="17pt"
          />
        </Box>
        <Bleed vertical="8px">
          <Inline space="6px">
            <NeutralPill textColor={isDarkMode ? 'labelQuinary' : 'labelTertiary'} label={i18n.t(i18n.l.perps.about.perp)} />
            {leverage && (
              <NeutralPill textColor={isDarkMode ? { custom: ETH_COLOR_DARK_ACCENT } : 'labelTertiary'} label={`${leverage}x`} />
            )}

            {side && (
              <Box
                paddingHorizontal={{ custom: 6.5 }}
                height={24}
                justifyContent="center"
                alignItems="center"
                borderRadius={10}
                borderWidth={5 / 3}
                backgroundColor={sideBackgroundColor}
                borderColor={{ custom: sideBackgroundColor }}
              >
                <Text align="right" size="15pt" color={{ custom: sideColor }} weight="heavy">
                  {side}
                </Text>
              </Box>
            )}
          </Inline>
        </Bleed>
      </Box>
    </Box>
  );
});

export const ChartSection = memo(function ChartSection({ symbol }: { symbol: string }) {
  const { accentColors } = usePerpsAccentColorContext();
  const { isDarkMode } = useColorMode();
  const labelSecondary = useForegroundColor('labelSecondary');

  const color = isDarkMode ? ETH_COLOR_DARK : labelSecondary;
  const backgroundColor = isDarkMode ? PERPS_BACKGROUND_DARK : PERPS_BACKGROUND_LIGHT;

  return (
    <Chart
      accentColors={{
        color: color,
        opacity12: opacity(color, 0.12),
        opacity24: opacity(color, 0.24),
        timeframeSelector: accentColors.opacity100,
      }}
      backgroundColor={backgroundColor}
      hyperliquidSymbol={symbol}
      hideChartTypeToggle
    />
  );
});

const HANDLE_COLOR = 'rgba(245, 248, 255, 0.3)';
const LIGHT_HANDLE_COLOR = 'rgba(9, 17, 31, 0.3)';

const PerpsDetailScreenContent = memo(function PerpsDetailScreenContent({ market }: { market: PerpMarket }) {
  const position = useHyperliquidAccountStore(state => state.getPosition(market.symbol));

  const { isDarkMode } = useColorMode();
  const backgroundColor = isDarkMode ? PERPS_BACKGROUND_DARK : PERPS_BACKGROUND_LIGHT;
  const colors = usePerpsAccentColorContext();
  const safeAreaInsets = useSafeAreaInsets();
  const aboutExpanded = useSharedValue(true);
  const historyExpanded = useSharedValue(true);

  const onToggleAbout = () => {
    'worklet';
    aboutExpanded.value = !aboutExpanded.value;
  };

  const onToggleHistory = () => {
    'worklet';
    historyExpanded.value = !historyExpanded.value;
  };

  return (
    <>
      <SlackSheet
        backgroundColor={backgroundColor}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...(Platform.OS === 'ios' ? { height: '100%' } : {})}
        scrollEnabled
        removeTopPadding
        hideHandle
        showsVerticalScrollIndicator={false}
        additionalTopPadding={false}
        scrollIndicatorInsets={{
          bottom: safeAreaInsets.bottom,
          top: safeAreaInsets.top + 32,
        }}
      >
        <Box
          gap={28}
          paddingTop={{ custom: 96 }}
          paddingBottom={{ custom: SHEET_FOOTER_HEIGHT + safeAreaInsets.bottom }}
          paddingHorizontal="24px"
        >
          <NameAndPriceSection symbol={market.symbol} leverage={position?.leverage} side={position?.side} />
          <Bleed horizontal="24px" top="8px">
            <ChartSection symbol={market.symbol} />
          </Bleed>
          {position && (
            <>
              <OpenPositionSection market={market} />
              <Separator color={'separatorTertiary'} direction="horizontal" thickness={1} />
              <TriggerOrdersSection symbol={market.symbol} />
            </>
          )}
          <Separator color={'separatorTertiary'} direction="horizontal" thickness={1} />
          <CollapsibleSectionBase
            iconColor={colors.accentColors.opacity100}
            icon="􀠒"
            iconComponent={<HyperliquidTokenIcon size={24} symbol={market.symbol} />}
            content={<AboutSection market={market} />}
            primaryText={i18n.t(i18n.l.perps.about.title)}
            expanded={aboutExpanded}
            onToggle={onToggleAbout}
          />
          <SpotTradeSection market={market} />
          <Separator color={'separatorTertiary'} direction="horizontal" thickness={1} />
          <CollapsibleSectionBase
            iconColor={colors.accentColors.opacity100}
            icon="􀐫"
            content={<HistorySection market={market} />}
            primaryText={i18n.t(i18n.l.perps.history.title)}
            expanded={historyExpanded}
            onToggle={onToggleHistory}
          />
        </Box>
      </SlackSheet>
      <Box position="absolute" top="0px" left="0px" right="0px" width="full" pointerEvents="none">
        <Box backgroundColor={backgroundColor} height={safeAreaInsets.top + (Platform.OS === 'android' ? 24 : 12)} width="full">
          <Box
            height={{ custom: 5 }}
            width={{ custom: 36 }}
            borderRadius={3}
            position="absolute"
            style={{ backgroundColor: isDarkMode ? HANDLE_COLOR : LIGHT_HANDLE_COLOR, bottom: 0, alignSelf: 'center' }}
          />
        </Box>
        <EasingGradient
          endColor={backgroundColor}
          startColor={backgroundColor}
          endOpacity={0}
          startOpacity={1}
          style={{ height: 32, width: '100%', pointerEvents: 'none' }}
        />
      </Box>
      <SheetFooter backgroundColor={backgroundColor} market={market} />
    </>
  );
});

export const PerpsDetailScreen = () => {
  const {
    params: { market },
  } = useRoute<RouteProp<RootStackParamList, typeof Routes.PERPS_DETAIL_SCREEN>>();

  return (
    <PerpsAccentColorContextProvider>
      <PerpsDetailScreenContent market={market} />
    </PerpsAccentColorContextProvider>
  );
};
