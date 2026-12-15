import React, { memo, useCallback } from 'react';

import Animated, { FadeIn, useSharedValue } from 'react-native-reanimated';

import { analytics } from '@/analytics';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import { CollapsibleSectionBase } from '@/components/collapsible/CollapsibleSectionBase';
import { Box, Separator, useColorMode, useForegroundColor } from '@/design-system';
import { getUniqueId } from '@/entities/assetId';
import { formatCurrency } from '@/features/currency/utils/formatCurrency';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { LinkedMarketCard } from '@/features/perps/components/LinkedMarketCard';
import { usePerpMarketLinksStore } from '@/features/perps/stores/perpMarketLinksStore';
import { type PerpMarket } from '@/features/perps/types';
import { hasDisplayablePrice } from '@/features/perps/utils/hasDisplayablePrice';
import { type PerpMarketLinks } from '@/features/perps/utils/perpMarketLinks';
import * as i18n from '@/languages';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useExternalToken, type FormattedExternalAsset } from '@/resources/assets/externalAssetsQuery';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';

const ENTERING = FadeIn.duration(160);
const CARD_BG_DARK = 'rgba(255, 255, 255, 0.03)';
const CARD_BG_LIGHT = 'rgba(9, 17, 31, 0.03)';

type SpotToken = NonNullable<PerpMarketLinks['spotToken']>;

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

  const onPress = useCallback(() => {
    analytics.track(analytics.event.linkedMarketCardPressed, {
      sourceType: 'perp',
      sourceMarket: symbol,
      destinationType: 'token',
      destinationAddress: token.address,
      destinationChainId: token.chainId,
    });
    Navigation.handleAction(Routes.EXPANDED_ASSET_SHEET_V2, { address: token.address, chainId: token.chainId, asset: token });
  }, [symbol, token]);

  return (
    <LinkedMarketCard
      accessibilityLabel={`${i18n.t(i18n.l.perps.spot_trade.title)}, ${name}`}
      backgroundColor={isDarkMode ? CARD_BG_DARK : CARD_BG_LIGHT}
      borderColor={borderColor}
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
      name={name}
      onPress={onPress}
      quote={
        hasDisplayablePrice(token.price?.value)
          ? {
              tokenId: getUniqueId(token.address, token.chainId),
              price: { fallback: formatPrice(String(token.price?.value)), format: formatPrice },
              change: { fallback: String(token.price?.relativeChange24h ?? 0) },
            }
          : undefined
      }
      ticker={ticker}
    />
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
