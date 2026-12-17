import { getAddress, isAddress } from '@ethersproject/address';
import { Contract } from '@ethersproject/contracts';
import { createBaseStore, createQueryStore } from '@storesjs/stores';
import { groupBy } from 'lodash';
import qs from 'qs';
import { TOKEN_SEARCH_URL } from 'react-native-dotenv';

import { type SearchAsset, type TokenSearchAssetKey } from '@/__swaps__/types/search';
import { getUniqueId } from '@/entities/assetId';
import { useDiscoverSearchQueryStore } from '@/features/discover/stores/discoverSearchQueryStore';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { isEvmChainId, type SupportedChainId } from '@/features/network/types/supportedChainId';
import { isSolanaAddress } from '@/features/solana/core/address';
import { useSolanaBalancesAddress } from '@/features/solana/data/solanaBalancesStore';
import {
  needsCrosschainSwapSearch,
  SWAP_MAX_UNVERIFIED_RESULTS,
  SWAP_MAX_VERIFIED_RESULTS,
  toSearchAssetDeployments,
  toSwapSearchResults,
  type SwapSearchResults,
} from '@/features/token-search/core/tokenSearch';
import { fetchTokenSearch, useTokenSearchV2EnabledStore } from '@/features/token-search/data/tokenSearch';
import { time } from '@/framework/core/utils/time';
import { RainbowFetchClient } from '@/framework/data/http/rainbowFetch';
import { getProvider } from '@/handlers/web3';
import { logger, RainbowError } from '@/logger';
import erc20ABI from '@/references/erc20-abi.json';
import { useSwapsStore } from '@/state/swaps/swapsStore';

import { getSwapSearchResults } from './supportedTokenSearch';
import { parseTokenSearchAcrossNetworks, parseTokenSearchResults } from './utils';

type SearchItemWithRelevance = SearchAsset & {
  relevance: number;
};

// ============ Constants & Types ============================================== //

// The backend's maximum page size
const TOKEN_SEARCH_LIMIT = 50;

const NO_RESULTS: SearchAsset[] = [];
const NO_VERIFIED_RESULTS: VerifiedResults = { crosschainResults: [], results: [] };
const NO_DISCOVER_RESULTS: DiscoverSearchResults = { verifiedAssets: [], highLiquidityAssets: [], lowLiquidityAssets: [] };

enum SearchMode {
  CurrentNetwork = 'currentNetwork',
  Crosschain = 'crosschain',
}

export enum TokenLists {
  HighLiquidity = 'highLiquidityAssets',
  LowLiquidity = 'lowLiquidityAssets',
  Verified = 'verifiedAssets',
}

type TokenSearchParams<List extends TokenLists = TokenLists> = {
  chainId: ChainId;
  list: List;
  query: string | undefined;
};

type DiscoverSearchParams = {
  list?: string;
  query: string;
  chainIds: string;
  tokenSearchV2: boolean;
};

export type VerifiedResults = {
  crosschainResults: SearchAsset[];
  results: SearchAsset[];
};

type DiscoverSearchResults = {
  verifiedAssets: SearchAsset[];
  highLiquidityAssets: SearchAsset[];
  lowLiquidityAssets: SearchAsset[];
};

// ============ Store Definitions ============================================== //

export const useSwapsSearchStore = createBaseStore<{ searchQuery: string }>(() => ({ searchQuery: '' }));

/**
 * Whether the swap token search reads the backend token search: with the flag on and a query typed. The list shown
 * before typing stays on the legacy stores, as the token search returns nothing for an empty query.
 */
/** The query and output chain the swap token search runs with, shared by the store and the list reading its cache. */
export const selectSwapTokenSearchQuery = (state: { searchQuery: string }) => state.searchQuery.trim();
export const selectSwapTokenSearchChainId = (state: { selectedOutputChainId: SupportedChainId | undefined }) =>
  state.selectedOutputChainId ?? ChainId.mainnet;

export function isSwapTokenSearchV2Active(
  tokenSearchV2Enabled: boolean,
  searchQuery: string,
  chainId: SupportedChainId = ChainId.mainnet
): boolean {
  return (tokenSearchV2Enabled || !isEvmChainId(chainId)) && searchQuery.trim() !== '';
}

export const useTokenSearchStore = createQueryStore<VerifiedResults, TokenSearchParams<TokenLists.Verified>>(
  {
    cacheTime: params => (params.query?.length ? time.seconds(15) : time.hours(1)),
    fetcher: searchVerifiedTokens,
    disableAutoRefetching: true,
    enabled: $ =>
      isEvmChainId($(useSwapsStore, selectSwapTokenSearchChainId)) &&
      !isSwapTokenSearchV2Active(
        $(useTokenSearchV2EnabledStore),
        $(useSwapsSearchStore, state => state.searchQuery)
      ),
    keepPreviousData: true,
    params: {
      list: TokenLists.Verified,
      chainId: $ => {
        const chainId = $(useSwapsStore, selectSwapTokenSearchChainId);
        return isEvmChainId(chainId) ? chainId : ChainId.mainnet;
      },
      query: $ => $(useSwapsSearchStore, state => (state.searchQuery.trim().length ? state.searchQuery.trim() : undefined)),
    },
    staleTime: time.minutes(2),
  },
  { persistThrottleMs: time.seconds(8), storageKey: 'verifiedTokenSearch' }
);

export const useUnverifiedTokenSearchStore = createQueryStore<SearchAsset[], TokenSearchParams<TokenLists.HighLiquidity>>(
  {
    cacheTime: params => ((params.query?.length ?? 0) > 2 ? time.seconds(15) : time.minutes(2)),
    fetcher: (params, abortController) => ((params.query?.length ?? 0) > 2 ? searchUnverifiedTokens(params, abortController) : NO_RESULTS),
    transform: (data, { query }) =>
      query && isAddress(query)
        ? getExactMatches(data, query, true, SWAP_MAX_UNVERIFIED_RESULTS)
        : data.slice(0, SWAP_MAX_UNVERIFIED_RESULTS),
    disableAutoRefetching: true,
    enabled: $ =>
      isEvmChainId($(useSwapsStore, selectSwapTokenSearchChainId)) &&
      !isSwapTokenSearchV2Active(
        $(useTokenSearchV2EnabledStore),
        $(useSwapsSearchStore, state => state.searchQuery)
      ),
    keepPreviousData: true,
    params: {
      list: TokenLists.HighLiquidity,
      chainId: $ => {
        const chainId = $(useSwapsStore, selectSwapTokenSearchChainId);
        return isEvmChainId(chainId) ? chainId : ChainId.mainnet;
      },
      query: $ => $(useSwapsSearchStore, state => state.searchQuery.trim()),
    },
    staleTime: time.minutes(2),
  },
  { persistThrottleMs: time.seconds(12), storageKey: 'unverifiedTokenSearch' }
);

type SwapTokenSearchParams = {
  includeSolana: boolean;
  query: string;
  chainId: SupportedChainId;
};

/**
 * The swap token search on the backend token search, read while {@link isSwapTokenSearchV2Active}. An empty query has
 * no results (`null`), so the list keeps the legacy default list until the first query is answered.
 */
export const useSwapTokenSearchStore = createQueryStore<SwapSearchResults | null, SwapTokenSearchParams>({
  cacheTime: time.seconds(15),
  fetcher: searchSwapTokens,
  disableAutoRefetching: true,
  enabled: $ =>
    $(useTokenSearchV2EnabledStore) || (!!$(useSolanaBalancesAddress) && !isEvmChainId($(useSwapsStore, selectSwapTokenSearchChainId))),
  keepPreviousData: true,
  params: {
    includeSolana: $ => !!$(useSolanaBalancesAddress),
    query: $ => $(useSwapsSearchStore, selectSwapTokenSearchQuery),
    chainId: $ => $(useSwapsStore, selectSwapTokenSearchChainId),
  },
  staleTime: time.minutes(2),
});

export const useDiscoverSearchStore = createQueryStore<DiscoverSearchResults, DiscoverSearchParams>(
  {
    fetcher: (params, abortController) => discoverSearchQueryFunction(params, abortController),
    cacheTime: params => (params.query?.length ? time.seconds(15) : time.hours(1)),
    disableAutoRefetching: true,
    keepPreviousData: true,
    params: {
      query: $ => $(useDiscoverSearchQueryStore, state => (state.searchQuery.trim().length ? state.searchQuery.trim() : '')),
      chainIds: $ => $(useBackendNetworksStore, state => state.getTokenSearchSupportedChainIds().join(',')),
      tokenSearchV2: $ => $(useTokenSearchV2EnabledStore),
    },
    staleTime: time.minutes(2),
  },
  { persistThrottleMs: time.seconds(8), storageKey: 'discoverTokenSearch' }
);

const sortForDefaultList = (tokens: SearchAsset[]) => {
  const curated = tokens.filter(asset => asset.highLiquidity && asset.isRainbowCurated && asset.icon_url);
  return curated.sort((a, b) => (b.market?.market_cap?.value || 0) - (a.market?.market_cap?.value || 0));
};

const sortTokensByRelevance = (tokens: SearchAsset[], query: string): SearchItemWithRelevance[] => {
  const normalizedQuery = query.toLowerCase().trim();
  const tokenWithRelevance: SearchItemWithRelevance[] = tokens.map(token => {
    const normalizedTokenName = token.name.toLowerCase();

    const normalizedTokenSymbol = token.symbol.toLowerCase();
    const tokenNameWords = normalizedTokenName.split(' ');
    const relevance = getTokenRelevance({
      token,
      normalizedTokenName,
      normalizedQuery,
      normalizedTokenSymbol,
      tokenNameWords,
    });
    return { ...token, relevance };
  });

  return tokenWithRelevance.sort((a, b) => b.relevance - a.relevance);
};

// higher number indicates higher relevance
const getTokenRelevance = ({
  token,
  normalizedTokenName,
  normalizedQuery,
  normalizedTokenSymbol,
  tokenNameWords,
}: {
  token: SearchAsset;
  normalizedTokenName: string;
  normalizedQuery: string;
  normalizedTokenSymbol?: string;
  tokenNameWords: string[];
}) => {
  // High relevance: Leading word in token name starts with query or exact match on symbol
  if (normalizedTokenName.startsWith(normalizedQuery) || (normalizedTokenSymbol && normalizedTokenSymbol === normalizedQuery)) {
    if (token.icon_url) {
      return 5.1;
    }
    return 5;
  }

  // Medium relevance: Non-leading word in token name starts with query
  if (tokenNameWords.some((word, index) => index !== 0 && word.startsWith(normalizedQuery))) {
    return 4;
  }

  // Low relevance: Token name contains query
  if (tokenNameWords.some(word => word.includes(normalizedQuery))) {
    return 3;
  }

  return 0;
};

const selectTopDiscoverSearchResults = ({
  abortController,
  searchQuery,
  data,
}: {
  abortController: AbortController | null;
  searchQuery: string;
  data: SearchAsset[];
}): DiscoverSearchResults => {
  if (abortController?.signal.aborted) return NO_DISCOVER_RESULTS;
  const results = data.filter(asset => {
    const hasIcon = asset.icon_url;
    const isMatch = hasIcon || searchQuery.length > 2;

    if (!isMatch) {
      const crosschainMatch = getExactMatches([asset], searchQuery, isAddress(searchQuery));
      return crosschainMatch.length > 0;
    }

    return isMatch;
  });
  if (abortController?.signal.aborted) return NO_DISCOVER_RESULTS;
  const topResults = searchQuery === '' ? sortForDefaultList(results) : sortTokensByRelevance(results, searchQuery);
  const { verifiedAssets, highLiquidityAssets, lowLiquidityAssets } = groupBy(topResults, searchResult => {
    if (searchResult.isVerified) {
      return 'verifiedAssets';
    } else if (searchResult.highLiquidity) {
      return 'highLiquidityAssets';
    } else {
      return 'lowLiquidityAssets';
    }
  });

  return {
    verifiedAssets,
    highLiquidityAssets,
    lowLiquidityAssets,
  };
};

// ============ Fetch Utils ==================================================== //

let tokenSearchClient: RainbowFetchClient | undefined;

const getTokenSearchClient = () => {
  const clientUrl = tokenSearchClient?.baseURL;
  const baseUrl = `${TOKEN_SEARCH_URL}/v3/tokens`;
  if (!tokenSearchClient || clientUrl !== baseUrl) {
    tokenSearchClient = new RainbowFetchClient({
      baseURL: baseUrl,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      timeout: time.seconds(15),
    });
  }
  return tokenSearchClient;
};

/**
 * Executes a token search fetch with error handling.
 * Endpoint currently returns tokens from unsupported chains.
 */
async function performTokenSearch(
  url: string,
  abortController: AbortController | null,
  errorContext: string,
  chainIds?: string
): Promise<SearchAsset[]> {
  try {
    const response = await getTokenSearchClient().get<{ data: SearchAsset[] }>(url, { abortController });
    if (!chainIds) return response.data.data;

    const allowedChainIds = chainIds.split(',').map(Number) as ChainId[];
    return response.data.data.filter(asset => allowedChainIds.includes(asset.chainId));
  } catch (e: unknown) {
    if (e instanceof Error && e.name === 'AbortError') return NO_RESULTS;
    logger.error(new RainbowError(`[${errorContext}]: Token search failed`), { url });
    return NO_RESULTS;
  }
}

// ============ Search Params Utils ============================================ //

/**
 * Constructs the search URL and base query parameters.
 * Parameters are alphabetized.
 */
function buildTokenSearchUrlParams<T extends TokenLists>({
  chainId,
  list,
  query,
}: TokenSearchParams<T>): {
  queryParams: Omit<TokenSearchParams<T>, 'chainId'>;
  isAddressSearch: boolean;
  url: string;
} {
  const queryParams = {
    list,
    query,
  };
  const isAddressSearch = !!query && isAddress(query);

  const url = `${chainId ? `/${chainId}` : ''}/?${qs.stringify(queryParams)}`;
  return { isAddressSearch, queryParams, url };
}

// ============ Search Result Utils ============================================ //

/**
 * Sorts an array of SearchAsset based on mode and, if provided, normalizedQuery.
 */
function sortSearchResults(assets: SearchAsset[], mode: SearchMode, normalizedQuery?: string): void {
  assets.sort((a, b) => {
    if (a.isNativeAsset !== b.isNativeAsset) return a.isNativeAsset ? -1 : 1;
    if (a.highLiquidity !== b.highLiquidity) return a.highLiquidity ? -1 : 1;

    if (mode === 'currentNetwork' && normalizedQuery) {
      const aNameMatch =
        !!normalizedQuery &&
        ((a.name && a.name.toLowerCase().includes(normalizedQuery)) || (a.symbol && a.symbol.toLowerCase().includes(normalizedQuery)));
      const bNameMatch =
        !!normalizedQuery &&
        ((b.name && b.name.toLowerCase().includes(normalizedQuery)) || (b.symbol && b.symbol.toLowerCase().includes(normalizedQuery)));
      if (aNameMatch !== bNameMatch) return aNameMatch ? -1 : 1;
    }

    return Object.keys(b.networks).length - Object.keys(a.networks).length;
  });
}

/**
 * Selects top search results based on the provided parameters.
 */
function selectTopSearchResults({
  abortController,
  data,
  isAddressSearch,
  mode,
  query,
  toChainId,
}: {
  abortController: AbortController | null;
  data: SearchAsset[];
  isAddressSearch: boolean;
  mode: SearchMode;
  query: string | undefined;
  toChainId: ChainId;
}): VerifiedResults {
  const normalizedQuery = query?.trim().toLowerCase();
  const queryHasMultipleChars = !!(normalizedQuery && normalizedQuery.length > 1);

  const matches: SearchAsset[] = [];
  let results: VerifiedResults;

  switch (mode) {
    case SearchMode.CurrentNetwork: {
      for (const asset of data) {
        if (abortController?.signal.aborted) break;
        if (asset.chainId === toChainId && (!!asset.icon_url || queryHasMultipleChars)) {
          matches.push(asset);
        }
      }
      sortSearchResults(matches, mode, normalizedQuery);
      results = { crosschainResults: [], results: matches.slice(0, SWAP_MAX_VERIFIED_RESULTS) };
      break;
    }
    case SearchMode.Crosschain: {
      for (const asset of data) {
        if (abortController?.signal.aborted) break;
        if (asset.chainId !== toChainId && queryHasMultipleChars && isExactMatch(asset, normalizedQuery, isAddressSearch)) {
          matches.push(asset);
        }
      }
      sortSearchResults(matches, mode, normalizedQuery);
      results = { crosschainResults: matches.slice(0, SWAP_MAX_VERIFIED_RESULTS), results: [] };
      break;
    }
  }

  if (abortController?.signal.aborted) return NO_VERIFIED_RESULTS;
  return results;
}

/**
 * Determines if an asset is an exact match for the query.
 */
function isExactMatch(asset: SearchAsset, query: string, isAddress: boolean): boolean {
  const normalizedQuery = query.trim().toLowerCase();
  return (
    asset.symbol?.toLowerCase() === normalizedQuery ||
    asset.name?.toLowerCase() === normalizedQuery ||
    (isAddress && asset.address?.toLowerCase() === normalizedQuery)
  );
}

/**
 * Retrieves exact matches from asset data.
 */
function getExactMatches(data: SearchAsset[], query: string, isAddress: boolean, slice?: number): SearchAsset[] {
  const results = data.filter(asset => isExactMatch(asset, query, isAddress));
  return slice !== undefined ? results.slice(0, slice) : results;
}

// ============ Token Search Keys & Threshold Utils ============================ //

export const ADDRESS_SEARCH_KEY: TokenSearchAssetKey[] = ['address'];
export const NAME_SYMBOL_SEARCH_KEYS: TokenSearchAssetKey[] = ['name', 'symbol'];

const getImportedAsset = async (searchQuery: string, chainId: number = ChainId.mainnet): Promise<SearchAsset[]> => {
  if (isAddress(searchQuery)) {
    const address = getAddress(searchQuery).toLowerCase();
    const provider = getProvider({ chainId });
    const tokenContract = new Contract(address, erc20ABI, provider);
    try {
      const [name, symbol, decimals] = await Promise.all([tokenContract.name(), tokenContract.symbol(), tokenContract.decimals()]);
      const uniqueId = getUniqueId(address, chainId);

      return [
        {
          chainId,
          address,
          decimals,
          highLiquidity: false,
          isRainbowCurated: false,
          isVerified: false,
          mainnetAddress: address,
          name,
          networks: {
            [chainId]: {
              address,
              decimals,
            },
          },
          symbol,
          uniqueId,
        } as SearchAsset,
      ];
    } catch (e) {
      logger.warn('[getImportedAsset]: error getting imported token data', { error: (e as Error).message });
      return [];
    }
  }
  return [];
};

export async function discoverSearchQueryFunction(
  { query, chainIds, tokenSearchV2 }: DiscoverSearchParams,
  abortController: AbortController | null
): Promise<DiscoverSearchResults> {
  // The new search returns nothing for an empty query, so the default list stays on the legacy search
  if (tokenSearchV2 && query !== '') return searchDiscoverTokens(query, chainIds, abortController);

  const queryParams: Omit<DiscoverSearchParams, 'chainIds' | 'tokenSearchV2'> = {
    query,
  };

  const isAddressSearch = query && isAddress(query);

  const searchDefaultVerifiedList = query === '';
  if (searchDefaultVerifiedList) {
    queryParams.list = 'verifiedAssets';
  }

  const url = `${searchDefaultVerifiedList ? `/${ChainId.mainnet}` : ''}/?${qs.stringify(queryParams)}`;

  try {
    const tokenSearchData = await performTokenSearch(url, abortController, 'searchVerifiedTokens', chainIds);

    if (isAddressSearch && (tokenSearchData.length || 0) === 0) {
      const result = await getImportedAsset(query);
      return {
        verifiedAssets: [],
        highLiquidityAssets: [],
        lowLiquidityAssets: result,
      };
    }
    return selectTopDiscoverSearchResults({
      abortController,
      data: parseTokenSearchAcrossNetworks(tokenSearchData),
      searchQuery: query,
    });
  } catch (e) {
    logger.error(new RainbowError('[discoverSearchQueryFunction]: Discover search failed'), { url });
    return NO_DISCOVER_RESULTS;
  }
}

/**
 * Swap search on the backend token search: results deployed on the output chain, and only when none of them is verified,
 * verified exact matches on other chains.
 */
async function searchSwapTokens(
  { query, chainId, includeSolana }: SwapTokenSearchParams,
  abortController: AbortController | null
): Promise<SwapSearchResults | null> {
  if (!query) return null;

  const nativeAssetByChain = useBackendNetworksStore.getState().getChainsNativeAsset();
  const isAddressQuery = isAddress(query) || isSolanaAddress(query);

  const onChain = getSwapSearchResults(
    await fetchTokenSearch({ query, category: 'CATEGORY_TOKENS', chainIds: [chainId], limit: TOKEN_SEARCH_LIMIT }, abortController),
    chainId,
    nativeAssetByChain,
    includeSolana
  );

  const crosschain = needsCrosschainSwapSearch(onChain, query)
    ? getSwapSearchResults(
        await fetchTokenSearch({ query, category: 'CATEGORY_TOKENS', limit: TOKEN_SEARCH_LIMIT }, abortController),
        chainId,
        nativeAssetByChain,
        includeSolana,
        query
      ).crosschain
    : [];

  return toSwapSearchResults({ onChain, crosschain, query, isAddressQuery });
}

/**
 * Discover search on the backend token search, which ranks results and looks addresses up itself, so its results are only
 * split by verification. Each deployment is its own row, as in the legacy search.
 */
async function searchDiscoverTokens(
  query: string,
  chainIds: string,
  abortController: AbortController | null
): Promise<DiscoverSearchResults> {
  try {
    const result = await fetchTokenSearch(
      { query, category: 'CATEGORY_TOKENS', chainIds: chainIds.split(',').map(Number) as ChainId[], limit: TOKEN_SEARCH_LIMIT },
      abortController
    );
    const assets = toSearchAssetDeployments(result, useBackendNetworksStore.getState().getChainsNativeAsset());
    return {
      verifiedAssets: assets.filter(asset => asset.isVerified),
      highLiquidityAssets: assets.filter(asset => !asset.isVerified),
      lowLiquidityAssets: [],
    };
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return NO_DISCOVER_RESULTS;
    logger.error(new RainbowError('[searchDiscoverTokens]: Discover search failed', e));
    return NO_DISCOVER_RESULTS;
  }
}

// ============ API Functions ================================================== //

/**
 * Searches for verified tokens.
 */
export async function searchVerifiedTokens(
  params: TokenSearchParams<TokenLists.Verified>,
  abortController: AbortController | null
): Promise<VerifiedResults> {
  const { chainId, query } = params;
  const { isAddressSearch, queryParams, url } = buildTokenSearchUrlParams(params);

  const results = await performTokenSearch(url, abortController, 'searchVerifiedTokens');

  if (isAddressSearch) {
    // If no results, check other chains for contract address matches
    if (!results.length && !abortController?.signal.aborted) {
      const crosschainUrl = `/?${qs.stringify(queryParams)}`;
      const crosschainData = await performTokenSearch(crosschainUrl, abortController, 'searchVerifiedTokens');

      const addressQuery = params.query?.trim().toLowerCase();
      const addressMatchesOnOtherChains = crosschainData.filter(
        a =>
          a.chainId !== chainId &&
          (a.address?.toLowerCase() === addressQuery || Object.values(a.networks).some(n => n?.address?.toLowerCase() === addressQuery))
      );

      return {
        crosschainResults: parseTokenSearchResults(addressMatchesOnOtherChains),
        results: [],
      };
    }

    return {
      crosschainResults: [],
      results: parseTokenSearchResults(results, chainId),
    };
  }

  // Standard, non-address search — if no results, check other chains for exact matches
  if (!results.length && query && query.length > 2 && !abortController?.signal.aborted) {
    const crosschainUrl = `/?${qs.stringify(queryParams)}`;
    const crosschainData = await performTokenSearch(crosschainUrl, abortController, 'searchVerifiedTokens');
    return selectTopSearchResults({
      abortController,
      data: parseTokenSearchResults(crosschainData),
      isAddressSearch,
      mode: SearchMode.Crosschain,
      query,
      toChainId: chainId,
    });
  }

  return selectTopSearchResults({
    abortController,
    data: parseTokenSearchResults(results, chainId),
    isAddressSearch,
    mode: SearchMode.CurrentNetwork,
    query,
    toChainId: chainId,
  });
}

/**
 * Searches for unverified tokens.
 */
async function searchUnverifiedTokens(
  params: TokenSearchParams<TokenLists.HighLiquidity>,
  abortController: AbortController | null
): Promise<SearchAsset[]> {
  const url = buildTokenSearchUrlParams(params).url;
  const results = await performTokenSearch(url, abortController, 'searchUnverifiedTokens');
  return parseTokenSearchResults(results, params.chainId);
}
