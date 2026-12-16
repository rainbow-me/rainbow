import React, { useMemo } from 'react';
import { Platform, ScrollView } from 'react-native';

import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { LinearTransition } from 'react-native-reanimated';

import { extractColorValueForColors } from '@/__swaps__/utils/swaps';
import { analytics } from '@/analytics';
import { SPRING_CONFIGS } from '@/components/animations/animationConfigs';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import { PANEL_BOTTOM_OFFSET, PanelSheet } from '@/components/PanelSheet/PanelSheet';
import { Bleed, Box, Separator, Text, useBackgroundColor, useColorMode, useForegroundColor } from '@/design-system';
import { type UnderlyingStock } from '@/entities/tokens';
import { useRemoteConfig } from '@/features/config/stores/remoteConfig';
import { MARKET_CARD_SKELETON_HEIGHT, MarketCardSkeleton } from '@/features/market/ui/components/MarketCard';
import { PerpMarketCard } from '@/features/perps/components/PerpMarketCard';
import { useHyperliquidMarketsStore } from '@/features/perps/stores/hyperliquidMarketsStore';
import { useStableValue } from '@/hooks/useStableValue';
import * as i18n from '@/languages';
import { useRoute } from '@/navigation/RouteContext';
import type Routes from '@/navigation/routesNames';
import { DEVICE_HEIGHT } from '@/utils/deviceUtils';
import safeAreaInsetValues from '@/utils/safeAreaInsetValues';

import { createUnderlyingAssetStore, type UnderlyingAssetListings } from '../data/underlyingAssetStore';
import { IssuerCard } from './IssuerCard';
import { openUnderlyingPerp, type ViewedListing } from './openIssuerToken';

const HORIZONTAL_PADDING = 32;
const CARD_GAP = 12;
/** Leaves the status bar and the sheet handle uncovered */
const MAX_PANEL_HEIGHT = DEVICE_HEIGHT - safeAreaInsetValues.top - PANEL_BOTTOM_OFFSET - 24;
/** Enough to fill the panel, so it opens at full height instead of growing when the listings arrive */
const SKELETON_CARD_COUNT = Math.ceil(MAX_PANEL_HEIGHT / (MARKET_CARD_SKELETON_HEIGHT + CARD_GAP));
const PANEL_LAYOUT = LinearTransition.springify()
  .mass(SPRING_CONFIGS.sheetTransition.mass)
  .damping(SPRING_CONFIGS.sheetTransition.damping)
  .stiffness(SPRING_CONFIGS.sheetTransition.stiffness);
// Android sheets are @gorhom bottom sheets, whose pan gesture swallows a plain ScrollView's
const SheetScrollView = Platform.OS === 'android' ? BottomSheetScrollView : ScrollView;

/** Cards and separators sit wider than the text, as in the design */
function Section({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <Box gap={24}>
      <Bleed horizontal="12px">
        <Separator color="separatorSecondary" thickness={1} />
      </Bleed>
      {title && (
        <Text color="label" size="22pt" weight="heavy">
          {title}
        </Text>
      )}
      <Bleed horizontal="12px">
        <Box gap={CARD_GAP}>{children}</Box>
      </Bleed>
    </Box>
  );
}

function NoListings() {
  return (
    <Section>
      <Text align="center" color="labelQuaternary" size="17pt" weight="heavy">
        {i18n.t(i18n.l.expanded_state.asset.no_data_available)}
      </Text>
    </Section>
  );
}

function PerpListing({
  accentColor,
  symbol,
  underlyingName,
  viewed,
}: {
  accentColor: string;
  symbol: string;
  underlyingName: string;
  viewed: ViewedListing;
}) {
  const market = useHyperliquidMarketsStore(state => state.getMarket(symbol));
  const { isDarkMode } = useColorMode();
  const backgroundColor = useBackgroundColor('fillQuaternary');
  const borderColor = useForegroundColor('separatorSecondary');
  const chevronColor = useForegroundColor('labelQuaternary');
  const accent = useMemo(
    () => ({
      color: accentColor,
      textOnAccent: extractColorValueForColors({ colors: { primary: accentColor } }).textColor[isDarkMode ? 'dark' : 'light'],
    }),
    [accentColor, isDarkMode]
  );

  if (!market) return <MarketCardSkeleton />;
  return (
    <PerpMarketCard
      accent={accent}
      backgroundColor={backgroundColor}
      borderColor={borderColor}
      chevronColor={chevronColor}
      market={market}
      onPress={() => {
        analytics.track(analytics.event.linkedMarketCardPressed, {
          sourceType: 'underlying_asset_sheet',
          underlyingAsset: underlyingName,
          destinationType: 'perp',
          destinationMarket: symbol,
        });
        openUnderlyingPerp(symbol, viewed);
      }}
    />
  );
}

function PerpsSection({
  isOnlyListing,
  symbol,
  underlying,
  viewed,
}: {
  isOnlyListing: boolean;
  symbol: string;
  underlying: UnderlyingStock & { accentColor: string };
  viewed: ViewedListing;
}) {
  const hasMarket = useHyperliquidMarketsStore(state => !!state.getMarket(symbol));
  const isMarketsSettled = useHyperliquidMarketsStore(state => state.getStatus('isSuccess') || state.getStatus('isError'));

  if (!hasMarket && isMarketsSettled) return isOnlyListing ? <NoListings /> : null;
  return (
    <Section title={i18n.t(i18n.l.expanded_state.underlying_asset_sheet.perps)}>
      <PerpListing accentColor={underlying.accentColor} symbol={symbol} underlyingName={underlying.name} viewed={viewed} />
    </Section>
  );
}

function Listings({
  issuers,
  perpSymbol,
  underlying,
  viewed,
}: {
  issuers: UnderlyingAssetListings['issuers'];
  perpSymbol: string | null;
  underlying: UnderlyingStock & { accentColor: string };
  viewed: ViewedListing;
}) {
  return (
    <>
      {perpSymbol && <PerpsSection isOnlyListing={issuers.length === 0} symbol={perpSymbol} underlying={underlying} viewed={viewed} />}
      {issuers.length > 0 && (
        <Section title={i18n.t(i18n.l.expanded_state.underlying_asset_sheet.top_issuers)}>
          {issuers.map(listing => (
            <IssuerCard key={listing.issuer.slug} listing={listing} perpSymbol={perpSymbol} underlying={underlying} viewed={viewed} />
          ))}
        </Section>
      )}
    </>
  );
}

export function UnderlyingAssetSheet() {
  const {
    params: { accentColor, address, chainId, iconUrl, name, viewing },
  } = useRoute<typeof Routes.UNDERLYING_ASSET_SHEET>();
  const listingsStore = useStableValue(() => createUnderlyingAssetStore({ address, chainId }));
  const listings = listingsStore(state => state.getData());
  const isSettled = listingsStore(state => state.getStatus('isSuccess') || state.getStatus('isError'));
  const perpsEnabled = useRemoteConfig('perps_enabled').perps_enabled;
  const perpSymbol = perpsEnabled ? (listings?.perpSymbol ?? null) : null;
  const hasListings = !!listings && (listings.issuers.length > 0 || !!perpSymbol);
  const viewed = useMemo<ViewedListing>(
    () => (viewing.type === 'perp' ? viewing : { type: 'token', address, chainId }),
    [address, chainId, viewing]
  );

  return (
    <PanelSheet borderRadius={38} innerBorderWidth={1} layoutAnimation={PANEL_LAYOUT}>
      <SheetScrollView style={{ maxHeight: MAX_PANEL_HEIGHT }}>
        <Box gap={28} paddingHorizontal={{ custom: HORIZONTAL_PADDING }} paddingTop={{ custom: 36 }} paddingBottom={{ custom: 32 }}>
          <Box gap={24}>
            <RainbowCoinIcon chainId={chainId} color={accentColor} icon={iconUrl} showBadge={false} size={56} symbol={name} />
            <Text color="label" size="26pt" weight="heavy">
              {name}
            </Text>
            <Text color="labelTertiary" size="17pt / 135%" weight="semibold">
              {i18n.t(i18n.l.expanded_state.underlying_asset_sheet.description, { underlying: name })}
            </Text>
          </Box>
          {hasListings && listings && (
            <Listings issuers={listings.issuers} perpSymbol={perpSymbol} underlying={{ accentColor, iconUrl, name }} viewed={viewed} />
          )}
          {!hasListings && !isSettled && (
            <Section>
              {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
                <MarketCardSkeleton key={index} />
              ))}
            </Section>
          )}
          {!hasListings && isSettled && <NoListings />}
        </Box>
      </SheetScrollView>
    </PanelSheet>
  );
}
