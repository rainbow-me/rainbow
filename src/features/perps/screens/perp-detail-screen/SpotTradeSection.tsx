import React, { memo, useCallback } from 'react';

import Animated, { FadeIn, useSharedValue } from 'react-native-reanimated';

import { analytics } from '@/analytics';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import { CollapsibleSectionBase } from '@/components/collapsible/CollapsibleSectionBase';
import { LiveTokenText } from '@/components/live-token-text/LiveTokenText';
import { useLiveTokenSharedValue } from '@/components/live-token-text/useLiveTokenValue';
import { Box, Separator, Text } from '@/design-system';
import { getUniqueId } from '@/entities/assetId';
import { formatCurrency } from '@/features/currency/utils/formatCurrency';
import { MarketPriceChange } from '@/features/discover/components/markets/cards/MarketPriceChange';
import { usePriceChangeColors } from '@/features/market/ui/hooks/usePriceChangeColors';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { LinkedMarketCard } from '@/features/perps/components/LinkedMarketCard';
import { usePerpsAccentColorContext } from '@/features/perps/context/PerpsAccentColorContext';
import { ROW_BG, ROW_BORDER } from '@/features/perps/screens/perp-detail-screen/AboutSection';
import { usePerpMarketLinksStore } from '@/features/perps/stores/perpMarketLinksStore';
import { type PerpMarket } from '@/features/perps/types';
import { type PerpMarketLinks } from '@/features/perps/utils/perpMarketLinks';
import * as i18n from '@/languages';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useExternalToken, type FormattedExternalAsset } from '@/resources/assets/externalAssetsQuery';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { select24hChange } from '@/state/liveTokens/selectors';

const ENTERING = FadeIn.duration(160);

type SpotToken = NonNullable<PerpMarketLinks['spotToken']>;

const SpotTokenCard = memo(function SpotTokenCard({ symbol, token }: { symbol: string; token: FormattedExternalAsset }) {
  const currency = userAssetsStoreManager(state => state.currency);
  const priceChangeColors = usePriceChangeColors();
  const tokenId = getUniqueId(token.address, token.chainId);
  const formatPrice = useCallback((price: string) => formatCurrency(price, { currency }), [currency]);
  const priceChange = useLiveTokenSharedValue({
    tokenId,
    selector: select24hChange,
    fallback: String(token.price?.relativeChange24h ?? 0),
    fallbackUpdatedAt: 0,
  });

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
      accessibilityLabel={`${i18n.t(i18n.l.perps.spot_trade.title)}, ${token.name}`}
      backgroundColor={ROW_BG}
      borderColor={ROW_BORDER}
      onPress={onPress}
    >
      <Box alignItems="center" flexDirection="row" gap={12}>
        <RainbowCoinIcon
          chainId={token.chainId}
          color={token.colors?.primary}
          icon={token.icon_url}
          showBadge={false}
          size={44}
          symbol={token.symbol}
        />
        <Box flexShrink={1} gap={12}>
          <Text color="label" numberOfLines={1} size="17pt" weight="bold">
            {token.name}
          </Text>
          <Box alignItems="center" flexDirection="row" gap={8}>
            <LiveTokenText
              color="labelTertiary"
              fallback={formatPrice(String(token.price?.value ?? 0))}
              fallbackUpdatedAt={0}
              format={formatPrice}
              numberOfLines={1}
              size="15pt"
              tokenId={tokenId}
              weight="semibold"
            />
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
          </Box>
        </Box>
      </Box>
    </LinkedMarketCard>
  );
});

const SpotTradeContent = memo(function SpotTradeContent({ symbol, spotToken }: { symbol: string; spotToken: SpotToken }) {
  const colors = usePerpsAccentColorContext();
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
          content={<SpotTokenCard symbol={symbol} token={token} />}
          expanded={expanded}
          icon="􀀂"
          iconColor={colors.accentColors.opacity100}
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
  const isSupportedChain = useBackendNetworksStore(state => !!spotToken && state.getSupportedChainIds().includes(spotToken.chainId));

  if (!spotToken || !isSupportedChain) return null;

  return <SpotTradeContent spotToken={spotToken} symbol={market.symbol} />;
});
