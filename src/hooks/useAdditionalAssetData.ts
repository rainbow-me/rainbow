import { useQuery } from '@tanstack/react-query';

import type { NativeCurrencyKey } from '@/features/currency/types';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { time } from '@/framework/core/utils/time';
import { metadataClient } from '@/graphql';
import { type Token } from '@/graphql/__generated__/metadata';

// Types
export type TokenMetadata = Pick<
  Token,
  | 'asset'
  | 'description'
  | 'volume1d'
  | 'marketCap'
  | 'totalSupply'
  | 'circulatingSupply'
  | 'fullyDilutedValuation'
  | 'links'
  | 'rainbow'
  | 'rainbowTokenDetails'
  | 'launchpad'
>;

// Types for the query arguments
type AdditionalAssetDataArgs = {
  address: string;
  chainId: ChainId;
  currency: NativeCurrencyKey;
};

// Query Key function
const createAdditionalAssetDataQueryKey = ({ address, chainId, currency }: AdditionalAssetDataArgs) => [
  'additionalAssetData',
  address,
  chainId,
  currency,
];

// Refactor the getAdditionalAssetData function to accept the new parameters
async function getAdditionalAssetData({ address, chainId, currency }: AdditionalAssetDataArgs): Promise<TokenMetadata | null> {
  const data = await metadataClient.tokenMetadata({
    address,
    chainId,
    currency,
  });
  if (data.token) {
    return data.token as TokenMetadata;
  }
  return null;
}

// Usage of the useQuery hook
export default function useAdditionalAssetData({ address, chainId, currency }: AdditionalAssetDataArgs) {
  return useQuery<TokenMetadata | null>(
    createAdditionalAssetDataQueryKey({ address, chainId, currency }),
    () => getAdditionalAssetData({ address, chainId, currency }),
    {
      enabled: !!address && !!chainId && !!currency, // Ensure all parameters are provided
      keepPreviousData: chainId !== SOLANA_CHAIN_ID,
      staleTime: time.minutes(1),
    }
  );
}
