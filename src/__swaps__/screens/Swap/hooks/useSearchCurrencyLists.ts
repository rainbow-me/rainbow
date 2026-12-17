import { useEffect, useMemo, useRef } from 'react';

import { isAddress } from '@ethersproject/address';
import { rankings } from 'match-sorter';
import { useDeepCompareMemo } from 'use-deep-compare';
import { type Address } from 'viem';

import {
  ADDRESS_SEARCH_KEY,
  isSwapTokenSearchV2Active,
  NAME_SYMBOL_SEARCH_KEYS,
  useSwapsSearchStore,
  useSwapTokenSearchStore,
  useTokenSearchStore,
  useUnverifiedTokenSearchStore,
} from '@/__swaps__/screens/Swap/resources/search/searchV2';
import { type ExtendedAnimatedAssetWithColors, type ParsedSearchAsset } from '@/__swaps__/types/assets';
import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { analytics } from '@/analytics';
import { getUniqueId } from '@/entities/assetId';
import { getEvmAssetNetwork } from '@/entities/assetNetworks';
import { ChainId } from '@/features/network/types/backendNetworks';
import { isEvmChainId, type SupportedChainId } from '@/features/network/types/supportedChainId';
import { isSolanaAddress } from '@/features/solana/core/address';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSolanaBalancesAddress } from '@/features/solana/data/solanaBalancesStore';
import { useSolanaSwapSelection } from '@/features/solana/data/swapSelection';
import { useTokenSearchV2EnabledStore } from '@/features/token-search/data/tokenSearch';
import { time } from '@/framework/core/utils/time';
import { isNativeAsset } from '@/handlers/assets';
import { addHexPrefix } from '@/handlers/web3';
import { getFavoriteAssets, useFavorites } from '@/resources/favorites';
import { useSwapsStore } from '@/state/swaps/swapsStore';
import { filterList } from '@/utils/search';

import { buildListSectionsData } from '../resources/search/buildTokenListSections';
import { usePopularTokensStore } from '../resources/search/discovery';
import { useSwapTokenSearchV2Results } from './useSwapTokenSearchV2Results';

const ANALYTICS_LOG_THROTTLE_MS = time.seconds(5);

export function useSearchCurrencyLists() {
  const toChainId = useSwapsStore(state => state.selectedOutputChainId ?? ChainId.mainnet);
  const lastTrackedTimeRef = useRef<number | null>(null);
  const legacyVerifiedAssets = useTokenSearchStore(state => state.getData());
  const legacyUnverifiedAssets = useUnverifiedTokenSearchStore(state => state.getData());
  const tokenSearchV2Results = useSwapTokenSearchV2Results();
  // Until the new search answers, the legacy stores still hold the default list
  const showTokenSearchV2 = tokenSearchV2Results !== undefined;
  const verifiedAssets = showTokenSearchV2
    ? { results: tokenSearchV2Results?.verified, crosschainResults: tokenSearchV2Results?.crosschain }
    : toChainId === SOLANA_CHAIN_ID
      ? undefined
      : legacyVerifiedAssets;
  const unverifiedAssets = showTokenSearchV2
    ? (tokenSearchV2Results?.unverified ?? null)
    : toChainId === SOLANA_CHAIN_ID
      ? null
      : legacyUnverifiedAssets;
  const cachedPopularAssets = usePopularTokensStore(state => state.getData());
  const { favoritesMetadata: favorites } = useFavorites();

  const sdkSelection = useSolanaSwapSelection(state => state.selection);
  const evmBridgedInputAsset = useSwapsStore(
    state => getBridgedAsset(state.inputAsset, state.selectedOutputChainId ?? ChainId.mainnet),
    isUniqueIdEqual
  );
  const bridgedInputAsset = sdkSelection ? null : evmBridgedInputAsset;
  const query = useSwapsSearchStore(state => state.searchQuery.trim());
  const popularAssets = isEvmChainId(toChainId) ? cachedPopularAssets : undefined;

  const getRecentSwapsByChain = useSwapsStore(state => state.getRecentSwapsByChain);
  const recentSwaps = useMemo(() => getRecentSwapsByChain(toChainId), [getRecentSwapsByChain, toChainId]);

  const [isContractSearch, keys] = useMemo(() => {
    const isContract = isAddress(query) || isSolanaAddress(query);
    return [isContract, isContract ? ADDRESS_SEARCH_KEY : NAME_SYMBOL_SEARCH_KEYS];
  }, [query]);

  const solanaEnabled = !!useSolanaBalancesAddress();
  const unfilteredFavorites = useMemo(() => {
    if (toChainId === SOLANA_CHAIN_ID && !solanaEnabled) return undefined;
    const filtered = getFavoriteAssets(favorites, toChainId).map<SwapTokenListAsset>(favToken => {
      const networks = favToken.networks;
      return {
        ...favToken,
        chainId: toChainId,
        highLiquidity: favToken?.highLiquidity ?? false,
        isRainbowCurated: favToken.isRainbowCurated ?? false,
        isVerified: favToken.isVerified ?? false,
        mainnetAddress: getEvmAssetNetwork(networks, ChainId.mainnet)?.address || favToken.mainnetAddress,
        networks: networks ?? {},
        type: favToken.type || undefined,
      };
    });
    return filtered.length ? filtered : undefined;
  }, [favorites, toChainId, solanaEnabled]);

  const filteredBridgeAsset = useMemo(() => {
    if (!bridgedInputAsset) return null;
    return filterBridgeAsset({ asset: bridgedInputAsset, filter: query, isAddress: isContractSearch }) ? bridgedInputAsset : null;
  }, [bridgedInputAsset, isContractSearch, query]);

  const favoritesList = useMemo(() => {
    if (query === '') return unfilteredFavorites;
    else {
      const filtered = filterList(unfilteredFavorites || [], isAddress(query) ? addHexPrefix(query).toLowerCase() : query, keys, {
        threshold: isContractSearch ? rankings.CASE_SENSITIVE_EQUAL : rankings.CONTAINS,
      });
      return filtered.length ? filtered : undefined;
    }
  }, [isContractSearch, keys, query, unfilteredFavorites]);

  const recentsForChain = useMemo(() => {
    const filtered = filterList(recentSwaps, query, keys, {
      threshold: isContractSearch ? rankings.CASE_SENSITIVE_EQUAL : rankings.CONTAINS,
      sorter: matchItems => matchItems.sort((a, b) => b.item.swappedAt - a.item.swappedAt),
    });
    return filtered.length ? filtered : undefined;
  }, [query, isContractSearch, keys, recentSwaps]);

  const popularAssetsForChain = useMemo(() => {
    if (!popularAssets) return undefined;
    if (!query) return popularAssets;
    const filtered = filterList(popularAssets, query, keys, {
      threshold: isContractSearch ? rankings.CASE_SENSITIVE_EQUAL : rankings.CONTAINS,
    });
    return filtered.length ? filtered : undefined;
  }, [isContractSearch, keys, popularAssets, query]);

  const data = useDeepCompareMemo(() => {
    return {
      isLoading: false,
      results: buildListSectionsData({
        combinedData: {
          bridgeAsset: filteredBridgeAsset,
          crosschainExactMatches: verifiedAssets?.crosschainResults,
          popularAssets: popularAssetsForChain,
          recentSwaps: recentsForChain,
          unverifiedAssets: unverifiedAssets,
          verifiedAssets: verifiedAssets?.results,
        },
        favoritesList,
        filteredBridgeAssetAddress: filteredBridgeAsset?.address,
      }),
    };
  }, [
    favoritesList,
    filteredBridgeAsset,
    popularAssetsForChain,
    recentsForChain,
    unverifiedAssets,
    verifiedAssets?.crosschainResults,
    verifiedAssets?.results,
  ]);

  useEffect(() => {
    const query = useSwapsSearchStore.getState().searchQuery.trim();
    const now = Date.now();
    if (
      query.length <= 2 ||
      (lastTrackedTimeRef.current && now - lastTrackedTimeRef.current < ANALYTICS_LOG_THROTTLE_MS) ||
      (isSwapTokenSearchV2Active(useTokenSearchV2EnabledStore.getState(), query, toChainId)
        ? useSwapTokenSearchStore
        : useTokenSearchStore
      ).getState().status !== 'success'
    ) {
      return;
    }
    lastTrackedTimeRef.current = now;
    const params = { screen: 'swap' as const, total_tokens: 0, no_icon: 0, query };
    for (const assetOrHeader of data.results) {
      if (assetOrHeader.listItemType === 'header') continue;
      if (!assetOrHeader.icon_url) params.no_icon += 1;
      params.total_tokens += 1;
    }
    analytics.track(analytics.event.tokenList, params);
  }, [data.results, toChainId]);

  return { ...data, favorites };
}

function getBridgedAsset(
  inputAsset: ExtendedAnimatedAssetWithColors | ParsedSearchAsset | null,
  toChainId: SupportedChainId
): SwapTokenListAsset | null {
  const isCrosschainSearch = inputAsset ? inputAsset.chainId !== toChainId : false;
  if (!inputAsset || !isCrosschainSearch || !inputAsset.bridging?.networks?.[toChainId]?.bridgeable) return null;

  if (!isEvmChainId(toChainId)) return null;
  const network = getEvmAssetNetwork(inputAsset.networks, toChainId);
  if (!network?.address) return null;

  return {
    ...inputAsset,
    address: network.address,
    chainId: toChainId,
    decimals: network.decimals,
    isNativeAsset: isNativeAsset(network.address, toChainId),
    isVerified: !!inputAsset.bridging?.isBridgeable, // isVerified is always undefined for user assets, so we use isBridgeable as a proxy
    mainnetAddress:
      getEvmAssetNetwork(inputAsset.networks, ChainId.mainnet)?.address ??
      (toChainId === ChainId.mainnet ? network.address : ('' as Address)),
    uniqueId: getUniqueId(network.address, toChainId),
  };
}

const filterBridgeAsset = ({
  asset,
  filter = '',
  isAddress,
}: {
  asset: SwapTokenListAsset | null | undefined;
  filter: string;
  isAddress: boolean;
}) => {
  const normalizedFilter = filter.toLowerCase();
  return (
    filter.length === 0 ||
    asset?.symbol?.toLowerCase().startsWith(normalizedFilter) ||
    asset?.name?.toLowerCase().startsWith(normalizedFilter) ||
    (isAddress && normalizedFilter === asset?.address?.toLowerCase())
  );
};

function isUniqueIdEqual(asset: SwapTokenListAsset | null, prevAsset: SwapTokenListAsset | null) {
  return asset?.uniqueId === prevAsset?.uniqueId;
}
