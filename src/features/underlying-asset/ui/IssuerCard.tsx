import React, { useState } from 'react';

import { analytics } from '@/analytics';
import ImgixImage from '@/components/images/ImgixImage';
import { Box, Text, TextIcon } from '@/design-system';
import { type UnderlyingStock } from '@/entities/tokens';
import { ListingFigure } from '@/features/market/ui/components/ListingFigure';
import { MarketCard } from '@/features/market/ui/components/MarketCard';
import * as i18n from '@/languages';

import { formatIssuerFigures } from '../core/marketFigures';
import { type IssuerListing } from '../data/underlyingAssetStore';
import { openIssuerToken, type ViewedListing } from './openIssuerToken';

const LISTING_ICON_SIZE = 40;
const ISSUER_ICON_RADIUS = 14;

function ListingFigureSeparator() {
  return <Box background="fillSecondary" borderRadius={1} height={{ custom: 10 }} width={{ custom: 1 }} />;
}

function IssuerIcon({ iconUrl, name }: { iconUrl: string; name: string }) {
  const [failed, setFailed] = useState(false);

  if (!iconUrl || failed) {
    return (
      <Box
        alignItems="center"
        background="fillSecondary"
        borderRadius={ISSUER_ICON_RADIUS}
        height={{ custom: LISTING_ICON_SIZE }}
        justifyContent="center"
        width={{ custom: LISTING_ICON_SIZE }}
      >
        <Text color="labelSecondary" size="17pt" weight="heavy">
          {name.slice(0, 1).toUpperCase()}
        </Text>
      </Box>
    );
  }

  return (
    // The fallback's fill holds the icon's shape while the image loads
    <Box
      background="fillSecondary"
      borderRadius={ISSUER_ICON_RADIUS}
      height={{ custom: LISTING_ICON_SIZE }}
      width={{ custom: LISTING_ICON_SIZE }}
    >
      <ImgixImage
        enableFasterImage
        onError={() => setFailed(true)}
        size={LISTING_ICON_SIZE}
        source={{ uri: iconUrl }}
        style={{ borderRadius: ISSUER_ICON_RADIUS, height: LISTING_ICON_SIZE, width: LISTING_ICON_SIZE }}
      />
    </Box>
  );
}

export function IssuerCard({
  listing,
  perpSymbol,
  underlying,
  viewed,
}: {
  listing: IssuerListing;
  perpSymbol: string | null;
  underlying: UnderlyingStock & { accentColor: string };
  viewed: ViewedListing;
}) {
  const { issuer, token } = listing;
  const figures = formatIssuerFigures(listing.stats);

  return (
    <MarketCard
      icon={<IssuerIcon iconUrl={issuer.iconUrl} name={issuer.name} />}
      onPress={() => {
        analytics.track(analytics.event.linkedMarketCardPressed, {
          sourceType: 'underlying_asset_sheet',
          underlyingAsset: underlying.name,
          destinationType: 'token',
          destinationAddress: token.address,
          destinationChainId: token.chainId,
        });
        openIssuerToken(token, viewed, underlying, perpSymbol);
      }}
    >
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={8}>
        <Box flexDirection="row" alignItems="flex-end" flexShrink={1} gap={4}>
          <Text color="label" numberOfLines={1} size="17pt" weight="bold" style={{ flexShrink: 1 }}>
            {issuer.name}
          </Text>
          <Text color="labelQuaternary" numberOfLines={1} size="13pt" weight="bold">
            {token.symbol}
          </Text>
        </Box>
        <Text color="label" size="17pt" weight="bold">
          {figures.price}
        </Text>
      </Box>
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={4}>
        <Box flexDirection="row" alignItems="center" gap={4}>
          <TextIcon color="labelQuaternary" containerSize={16} size="icon 12px" weight="bold">
            {'􀉬'}
          </TextIcon>
          <Text color="labelSecondary" size="13pt" weight="bold">
            {figures.holders}
          </Text>
        </Box>
        <ListingFigureSeparator />
        <ListingFigure label={i18n.t(i18n.l.expanded_state.underlying_asset_sheet.tvl)} value={figures.tvl} />
        <ListingFigureSeparator />
        <ListingFigure label={i18n.t(i18n.l.expanded_state.underlying_asset_sheet.volume_24h)} value={figures.volume} />
      </Box>
    </MarketCard>
  );
}
