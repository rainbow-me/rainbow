import { useQuery } from '@tanstack/react-query';

import { type AddressOrEth } from '@/__swaps__/types/assets';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { convertAmountAndPriceToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type SolanaAddress } from '@/features/solana/core/address';
import { type SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { metadataClient } from '@/graphql';
import { type Token } from '@/graphql/__generated__/metadata';
import { isNativeAsset } from '@/handlers/assets';
import { convertAmountToPercentageDisplay } from '@/helpers/utilities';
import { createQueryKey, queryClient, type QueryConfig, type QueryFunctionArgs, type QueryFunctionResult } from '@/react-query';

export const EXTERNAL_TOKEN_CACHE_TIME = 1000 * 60 * 60 * 24; // 24 hours
export const EXTERNAL_TOKEN_STALE_TIME = 1000 * 60; // 1 minute

// Types
type ExternalToken = Pick<Token, 'decimals' | 'iconUrl' | 'name' | 'networks' | 'symbol' | 'colors' | 'price' | 'transferable' | 'type'>;
export type FormattedExternalAsset<C extends SupportedChainId = ChainId> = ExternalToken & {
  address: C extends typeof SOLANA_CHAIN_ID ? SolanaAddress : AddressOrEth;
  chainId: C;
  icon_url?: string;
  isNativeAsset: boolean;
  native: {
    change: string;
    price: {
      amount: string;
      display: string;
    };
  };
};

// Query Types for External Token
type ExternalTokenArgs = {
  address: string;
  chainId: ChainId;
  currency: NativeCurrencyKey;
};
type FetchExternalTokenArgs = ExternalTokenArgs & {
  abortController?: AbortController | null;
};

// Query Key for Token Price
export const externalTokenQueryKey = ({ address, chainId, currency }: ExternalTokenArgs) =>
  createQueryKey('externalToken', { address, chainId, currency }, { persisterVersion: 1 });

type externalTokenQueryKey = ReturnType<typeof externalTokenQueryKey>;

// Helpers
const formatExternalAsset = (
  address: AddressOrEth,
  chainId: ChainId,
  asset: ExternalToken,
  nativeCurrency: NativeCurrencyKey
): FormattedExternalAsset => {
  return {
    ...asset,
    address,
    chainId,
    isNativeAsset: isNativeAsset(address as AddressOrEth, chainId),
    native: {
      change: asset?.price?.relativeChange24h ? convertAmountToPercentageDisplay(`${asset?.price?.relativeChange24h}`) : '',
      price: convertAmountAndPriceToNativeDisplay(1, asset?.price?.value || 0, nativeCurrency),
    },
    icon_url: asset?.iconUrl || undefined,
  };
};

// Query Function for Token Price
export async function fetchExternalToken({ abortController, address, chainId, currency }: FetchExternalTokenArgs) {
  const response = await metadataClient.externalToken(
    {
      address,
      chainId,
      currency,
    },
    { abortController }
  );
  if (response.token) {
    return formatExternalAsset(address as AddressOrEth, chainId, response.token, currency);
  } else {
    return null;
  }
}

export async function externalTokenQueryFunction({
  queryKey: [{ address, chainId, currency }],
}: QueryFunctionArgs<typeof externalTokenQueryKey>): Promise<FormattedExternalAsset | null> {
  if (!address || !chainId) return null;
  return await fetchExternalToken({ address, chainId, currency });
}

export type ExternalTokenQueryFunctionResult = QueryFunctionResult<typeof externalTokenQueryFunction>;

// Prefetch function for Token Price
export async function prefetchExternalToken({ address, chainId, currency }: ExternalTokenArgs) {
  await queryClient.prefetchQuery(
    externalTokenQueryKey({ address, chainId, currency }),
    async () => await fetchExternalToken({ address, chainId, currency }),
    {
      staleTime: EXTERNAL_TOKEN_STALE_TIME,
      cacheTime: EXTERNAL_TOKEN_CACHE_TIME,
    }
  );
}

// Query Hook for Token Price
export function useExternalToken(
  { address, chainId, currency }: ExternalTokenArgs,
  config: QueryConfig<ExternalTokenQueryFunctionResult, Error, externalTokenQueryKey> = {}
) {
  return useQuery(externalTokenQueryKey({ address, chainId, currency }), externalTokenQueryFunction, {
    staleTime: EXTERNAL_TOKEN_STALE_TIME,
    cacheTime: EXTERNAL_TOKEN_CACHE_TIME,
    enabled: !!address && !!chainId,
    ...config,
  });
}
