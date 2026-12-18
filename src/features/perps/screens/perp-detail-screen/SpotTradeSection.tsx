import React, { memo, useCallback } from 'react';

import Animated, { FadeIn, useSharedValue } from 'react-native-reanimated';

import { analytics } from '@/analytics';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import { CollapsibleSectionBase } from '@/components/collapsible/CollapsibleSectionBase';
import { useLiveTokenSharedValue } from '@/components/live-token-text/useLiveTokenValue';
import { Box, Separator, Text, useColorMode, useForegroundColor } from '@/design-system';
import { getUniqueId } from '@/entities/assetId';
import { formatCurrency } from '@/features/currency/utils/formatCurrency';
import { MarketPriceChange } from '@/features/discover/components/markets/cards/MarketPriceChange';
import { MarketCard } from '@/features/market/ui/components/MarketCard';
import { usePriceChangeColors } from '@/features/market/ui/hooks/usePriceChangeColors';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { LivePrice } from '@/features/perps/components/LivePrice';
import { usePerpMarketLinksStore } from '@/features/perps/stores/perpMarketLinksStore';
import { type PerpMarket } from '@/features/perps/types';
import { hasDisplayablePrice } from '@/features/perps/utils/hasDisplayablePrice';
import { type PerpMarketLinks } from '@/features/perps/utils/perpMarketLinks';
import * as i18n from '@/languages';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useExternalToken, type FormattedExternalAsset } from '@/resources/assets/externalAssetsQuery';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { select24hChange } from '@/state/liveTokens/selectors';

const ENTERING = FadeIn.duration(160);
const CARD_BG_DARK = 'rgba(255, 255, 255, 0.03)';
const CARD_BG_LIGHT = 'rgba(9, 17, 31, 0.03)';

type SpotToken = NonNullable<PerpMarketLinks['spotToken']>;

function LivePriceChange({ fallback, tokenId }: { fallback: string; tokenId: string }) {
  const priceChangeColors = usePriceChangeColors();
  const priceChange = useLiveTokenSharedValue({ tokenId, selector: select24hChange, fallback, fallbackUpdatedAt: 0 });

  return (
    <Box alignItems="center" flexDirection="row" gap={2}>
      <MarketPriceChange
        arrowHeight={8}
        arrowSize="icon 11px"
        arrowWidth={12}
        priceChange={priceChange}
        priceChangeColors={priceChangeColors}
        textSize="15pt"
      />
    </Box>
  );
}

const SpotTokenCard = memo(function SpotTokenCard({
  name,
  symbol,
  ticker,
  token,
}: {
  name: string;
  symbol: string;
  ticker: string;
  token: FormattedExternalAsset;
}) {
  const { isDarkMode } = useColorMode();
  const currency = userAssetsStoreManager(state => state.currency);
  const borderColor = useForegroundColor('separatorTertiary');
  const formatPrice = useCallback((price: string) => formatCurrency(price, { currency }), [currency]);

  const tokenId = getUniqueId(token.address, token.chainId);
  const hasPrice = hasDisplayablePrice(token.price?.value);

  const onPress = useCallback(() => {
    analytics.track(analytics.event.linkedMarketCardPressed, {
      sourceType: 'perp',
      sourceMarket: symbol,
      destinationType: 'token',
      destinationAddress: token.address,
      destinationChainId: token.chainId,
    });
    Navigation.handleAction(Routes.EXPANDED_ASSET_SHEET_V2, {
      address: token.address,
      chainId: token.chainId,
      asset: token,
      stockPerpSymbol: symbol,
    });
  }, [symbol, token]);

  return (
    <MarketCard
      accessibilityLabel={`${i18n.t(i18n.l.perps.spot_trade.title)}, ${name}`}
      colors={{ background: isDarkMode ? CARD_BG_DARK : CARD_BG_LIGHT, border: borderColor }}
      icon={
        <RainbowCoinIcon
          chainId={token.chainId}
          color={token.colors?.primary}
          icon={token.icon_url}
          showBadge={false}
          size={44}
          symbol={token.symbol}
        />
      }
      onPress={onPress}
    >
      <Box alignItems="center" flexDirection="row" gap={8} justifyContent="space-between">
        <Text color="label" numberOfLines={1} size="17pt" style={{ flexShrink: 1 }} weight="bold">
          {name}
        </Text>
        {hasPrice && <LivePrice fallback={formatPrice(String(token.price?.value))} format={formatPrice} tokenId={tokenId} />}
      </Box>
      <Box alignItems="center" flexDirection="row" gap={8} justifyContent="space-between">
        <Text color="labelTertiary" numberOfLines={1} size="15pt" style={{ flexShrink: 1 }} weight="semibold">
          {ticker}
        </Text>
        {hasPrice && <LivePriceChange fallback={String(token.price?.relativeChange24h ?? 0)} tokenId={tokenId} />}
      </Box>
    </MarketCard>
  );
});

const SpotTradeContent = memo(function SpotTradeContent({
  symbol,
  spotToken,
  underlyingAsset,
}: {
  symbol: string;
  spotToken: SpotToken;
  underlyingAsset: PerpMarketLinks['underlyingAsset'];
}) {
  const iconColor = useForegroundColor('labelTertiary');
  const currency = userAssetsStoreManager(state => state.currency);
  const expanded = useSharedValue(true);
  const { data: token } = useExternalToken({ address: spotToken.address, chainId: spotToken.chainId, currency });

  const onToggle = () => {
    'worklet';
    expanded.value = !expanded.value;
  };

  if (!token) return null;

  return (
    <Animated.View entering={ENTERING}>
      <Box gap={28}>
        <Separator color="separatorTertiary" direction="horizontal" thickness={1} />
        <CollapsibleSectionBase
          content={
            <SpotTokenCard
              name={underlyingAsset?.name ?? token.name}
              symbol={symbol}
              ticker={underlyingAsset?.ticker ?? token.symbol}
              token={token}
            />
          }
          expanded={expanded}
          icon="􀍷"
          iconColor={iconColor}
          onToggle={onToggle}
          primaryText={i18n.t(i18n.l.perps.spot_trade.title)}
        />
      </Box>
    </Animated.View>
  );
});

/** The token the backend links the market to, when the app supports its chain */
export const SpotTradeSection = memo(function SpotTradeSection({ market }: { market: PerpMarket }) {
  const spotToken = usePerpMarketLinksStore(state => state.getLinks(market.symbol)?.spotToken);
  const underlyingAsset = usePerpMarketLinksStore(state => state.getLinks(market.symbol)?.underlyingAsset);
  const isSupportedChain = useBackendNetworksStore(state => !!spotToken && state.getSupportedChainIds().includes(spotToken.chainId));

  if (!spotToken || !isSupportedChain) return null;

  return <SpotTradeContent spotToken={spotToken} symbol={market.symbol} underlyingAsset={underlyingAsset} />;
});
