import { useCallback, useMemo, useRef } from 'react';

import { isAddress } from '@ethersproject/address';
import { rankings } from 'match-sorter';

import { useDiscoverSearchStore } from '@/__swaps__/screens/Swap/resources/search/searchV2';
import { type SwapTokenListAsset, type TokenSearchAssetKey, type TokenSearchThreshold } from '@/__swaps__/types/search';
import { getEvmAssetNetwork } from '@/entities/assetNetworks';
import {
  useDiscoverSearchChainId,
  useDiscoverSearchChainIds,
  useDiscoverSearchQueryStore,
} from '@/features/discover/stores/discoverSearchQueryStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { isSolanaAddress } from '@/features/solana/core/address';
import { useTokenSearchV2EnabledStore } from '@/features/token-search/data/tokenSearch';
import { addHexPrefix } from '@/handlers/web3';
import tokenSectionTypes from '@/helpers/tokenSectionTypes';
import * as i18n from '@/languages';
import { getFavoriteAssets, useFavorites } from '@/resources/favorites';
import { filterList } from '@/utils/search';

import { useTheme } from '../theme/ThemeContext';

const MAX_VERIFIED_RESULTS = 24;
const MAX_HIGH_LIQUIDITY_RESULTS = 6;
const MAX_LOW_LIQUIDITY_RESULTS = 6;

const abcSort = (list: any[], key?: string) => {
  return list.sort((a, b) => {
    return key ? a[key]?.localeCompare(b[key]) : a?.localeCompare(b);
  });
};

export const useSearchCurrencyList = () => {
  const searchQuery = useDiscoverSearchQueryStore(state => state.searchQuery.trim());
  const selectedChainId = useDiscoverSearchChainId();
  const chainIds = useDiscoverSearchChainIds(chains => chains.join(','));
  const tokenSearchV2 = useTokenSearchV2EnabledStore();
  const searching = useMemo(() => searchQuery !== '', [searchQuery]);

  const { favoritesMetadata: favoriteMap } = useFavorites();
  const unfilteredFavorites = useMemo(() => {
    return getFavoriteAssets(favoriteMap, selectedChainId ?? ChainId.mainnet).map<SwapTokenListAsset>(favToken => {
      const networks = favToken.networks;
      return {
        ...favToken,
        highLiquidity: favToken.highLiquidity ?? false,
        isRainbowCurated: favToken.isRainbowCurated ?? false,
        isVerified: favToken.isVerified ?? false,
        networks: networks ?? {},
        mainnetAddress: getEvmAssetNetwork(networks, ChainId.mainnet)?.address || favToken.mainnetAddress,
      };
    });
  }, [favoriteMap, selectedChainId]);

  // EVM addresses match in any letter case; Solana addresses only in their own
  const evmAddressQuery = isAddress(searchQuery.toLowerCase()) ? addHexPrefix(searchQuery).toLowerCase() : undefined;

  const memoizedData = useMemo(() => {
    const queryIsAddress = !!evmAddressQuery || isSolanaAddress(searchQuery);
    const keys: TokenSearchAssetKey[] = queryIsAddress ? ['address'] : ['name', 'symbol'];
    const threshold: TokenSearchThreshold = queryIsAddress ? 'CASE_SENSITIVE_EQUAL' : 'CONTAINS';
    const enableUnverifiedSearch = searchQuery.length > 2;

    return {
      queryIsAddress,
      keys,
      threshold,
      enableUnverifiedSearch,
    };
  }, [evmAddressQuery, searchQuery]);

  const favoriteAssets = useMemo(() => {
    if (searchQuery === '') {
      return unfilteredFavorites;
    } else {
      return filterList(unfilteredFavorites || [], evmAddressQuery ?? searchQuery, memoizedData.keys, {
        threshold: memoizedData.queryIsAddress ? rankings.CASE_SENSITIVE_EQUAL : rankings.CONTAINS,
      });
    }
  }, [evmAddressQuery, memoizedData.keys, memoizedData.queryIsAddress, searchQuery, unfilteredFavorites]);

  const { colors } = useTheme();

  const answer = useDiscoverSearchStore(
    state => state.getCacheEntry({ query: searchQuery, chainId: selectedChainId, chainIds, tokenSearchV2 })?.data
  );
  const failed = useDiscoverSearchStore(state => state.getStatus('isError'));
  // While a query loads, the previous list stays, but only within the same networks
  const scope = `${selectedChainId ?? 'all'}:${chainIds}:${tokenSearchV2}`;
  const lastAnswer = useRef<{ scope: string; data: NonNullable<typeof answer> } | null>(null);
  if (answer) lastAnswer.current = { scope, data: answer };
  else if (lastAnswer.current?.scope !== scope) lastAnswer.current = null;
  const searchResultAssets = answer ?? (failed ? undefined : lastAnswer.current?.data);
  const loading = useDiscoverSearchStore(state => state.getStatus('isLoading'));

  const removeFavoritesAndEnforceResultsLimit = useCallback(
    (assets: SwapTokenListAsset[] | undefined, maxResults: number) => {
      return (assets || []).filter(asset => !favoriteAssets.some(fav => fav.uniqueId === asset.uniqueId)).slice(0, maxResults);
    },
    [favoriteAssets]
  );

  const currencyList = useMemo(() => {
    const list = [];
    const verifiedAssets = removeFavoritesAndEnforceResultsLimit(searchResultAssets?.verifiedAssets, MAX_VERIFIED_RESULTS);
    const highLiquidityAssets = removeFavoritesAndEnforceResultsLimit(searchResultAssets?.highLiquidityAssets, MAX_HIGH_LIQUIDITY_RESULTS);
    const lowLiquidityAssets = removeFavoritesAndEnforceResultsLimit(searchResultAssets?.lowLiquidityAssets, MAX_LOW_LIQUIDITY_RESULTS);

    if (searching) {
      if (favoriteAssets?.length) {
        list.push({
          color: colors.yellowFavorite,
          data: abcSort(favoriteAssets, 'name'),
          key: 'favorites',
          title: i18n.t(
            i18n.l.exchange.token_sections[tokenSectionTypes.favoriteTokenSection as keyof typeof i18n.l.exchange.token_sections]
          ),
        });
      }
      if (verifiedAssets?.length) {
        list.push({
          data: verifiedAssets,
          key: 'verified',
          title: i18n.t(
            i18n.l.exchange.token_sections[tokenSectionTypes.verifiedTokenSection as keyof typeof i18n.l.exchange.token_sections]
          ),
          useGradientText: true,
        });
      }
      if (highLiquidityAssets?.length) {
        list.push({
          data: highLiquidityAssets,
          key: 'highLiquidity',
          title: i18n.t(
            i18n.l.exchange.token_sections[tokenSectionTypes.unverifiedTokenSection as keyof typeof i18n.l.exchange.token_sections]
          ),
        });
      }
      if (lowLiquidityAssets?.length) {
        list.push({
          data: lowLiquidityAssets,
          key: 'lowLiquidity',
          title: i18n.t(
            i18n.l.exchange.token_sections[tokenSectionTypes.lowLiquidityTokenSection as keyof typeof i18n.l.exchange.token_sections]
          ),
        });
      }
    } else {
      if (favoriteAssets?.length) {
        list.push({
          color: colors.yellowFavorite,
          data: abcSort(favoriteAssets, 'name'),
          key: 'unfilteredFavorites',
          title: i18n.t(
            i18n.l.exchange.token_sections[tokenSectionTypes.favoriteTokenSection as keyof typeof i18n.l.exchange.token_sections]
          ),
        });
      }
      if (verifiedAssets?.length) {
        list.push({
          data: verifiedAssets,
          key: 'verified',
          title: i18n.t(
            i18n.l.exchange.token_sections[tokenSectionTypes.verifiedTokenSection as keyof typeof i18n.l.exchange.token_sections]
          ),
          useGradientText: true,
        });
      }
    }
    return list;
  }, [searchResultAssets, searching, favoriteAssets, colors.yellowFavorite]);

  return {
    swapCurrencyList: currencyList,
    swapCurrencyListLoading: loading,
  };
};
