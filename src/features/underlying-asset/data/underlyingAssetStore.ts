import { createQueryStore } from '@storesjs/stores';

import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { metadataClient } from '@/graphql';
import { type UnderlyingAssetQuery } from '@/graphql/__generated__/metadata';

type IssuerTokenResult = NonNullable<UnderlyingAssetQuery['underlyingAsset']>['issuerTokens'][number];

export type IssuerListing = Omit<IssuerTokenResult, 'token'> & {
  token: Omit<IssuerTokenResult['token'], 'chainId'> & { chainId: ChainId };
};

export type UnderlyingAssetListings = {
  perpSymbol: string | null;
  /** In the backend's order: each issuer's most liquid token, by 24h volume */
  issuers: IssuerListing[];
};

type UnderlyingAssetParams = { address: string; chainId: ChainId };

export function createUnderlyingAssetStore(params: UnderlyingAssetParams) {
  return createQueryStore<UnderlyingAssetListings | null, UnderlyingAssetParams>({ fetcher: fetchUnderlyingAsset, params });
}

async function fetchUnderlyingAsset({ address, chainId }: UnderlyingAssetParams): Promise<UnderlyingAssetListings | null> {
  const { underlyingAsset } = await metadataClient.underlyingAsset({ address, chainId });
  if (!underlyingAsset) return null;

  // A token on a chain the app doesn't support couldn't open its sheet
  const supportedChainIds = new Set<number>(useBackendNetworksStore.getState().getSupportedChainIds());
  const issuers = underlyingAsset.issuerTokens.filter((issuerToken): issuerToken is IssuerListing =>
    supportedChainIds.has(issuerToken.token.chainId)
  );
  return { perpSymbol: underlyingAsset.perpMarket?.market ?? null, issuers };
}
