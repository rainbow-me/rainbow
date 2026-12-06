import { createBaseStore } from '@storesjs/stores';
import { useQuery } from '@tanstack/react-query';
import { omit } from 'lodash';
import isEqual from 'react-fast-compare';

import { type AddressOrEth, type UniqueId } from '@/__swaps__/types/assets';
import { analytics } from '@/analytics';
import { getUniqueId } from '@/entities/assetId';
import type { RainbowToken } from '@/entities/tokens';
import { IS_TEST } from '@/env';
import { NativeCurrencyKeys } from '@/features/currency/types';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId, type Network } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type SolanaAddress } from '@/features/solana/core/address';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { time } from '@/framework/core/utils/time';
import { logger, RainbowError } from '@/logger';
import { createQueryKey, queryClient } from '@/react-query';
import { DAI_ADDRESS, ETH_ADDRESS, SOCKS_ADDRESS, WBTC_ADDRESS, WETH_ADDRESS } from '@/references/constants';
import promiseUtils from '@/utils/promise';

import { externalTokenQueryKey, fetchExternalToken } from './assets/externalAssetsQuery';

export const favoritesQueryKey = createQueryKey('favorites', {}, { persisterVersion: 4 });

const base_favorites = [DAI_ADDRESS, ETH_ADDRESS, SOCKS_ADDRESS, WBTC_ADDRESS];
// This makes WETH easier to find in e2e tests
const DEFAULT_FAVORITES = IS_TEST ? [...base_favorites, WETH_ADDRESS] : base_favorites;

export type SolanaFavorite = Pick<RainbowToken, 'name' | 'symbol' | 'decimals' | 'icon_url' | 'isVerified'> & {
  address: SolanaAddress;
  chainId: typeof SOLANA_CHAIN_ID;
  isNativeAsset: boolean;
  uniqueId: string;
  favorite: true;
};
type Favorite = RainbowToken | SolanaFavorite;
type Favorites = Record<UniqueId, Favorite>;
type SolanaFavoriteInput = Omit<SolanaFavorite, 'uniqueId' | 'favorite'>;

interface FavoritesState {
  favorites: Favorites | undefined;
}

const useFavoritesStore = createBaseStore<FavoritesState>(
  () => ({
    favorites: initializeFavorites(),
  }),
  { storageKey: 'favoritedTokens' }
);

function initializeFavorites() {
  return queryClient.getQueryData<Favorites>(favoritesQueryKey);
}

/**
 * Returns a map of the given `addresses` to their corresponding `RainbowToken` metadata.
 */
async function fetchMetadata(addresses: string[], chainId = ChainId.mainnet) {
  const favoritesMetadata: Record<UniqueId, RainbowToken> = {};
  const newFavoritesMeta: Record<UniqueId, RainbowToken> = {};
  const network = useBackendNetworksStore.getState().getChainsName()[chainId];

  // Map addresses to an array of promises returned by fetchExternalToken
  const fetchPromises: Promise<void>[] = addresses.map(async address => {
    const externalAsset = await queryClient.fetchQuery(
      externalTokenQueryKey({ address, chainId, currency: NativeCurrencyKeys.USD }),
      async () => fetchExternalToken({ address, chainId, currency: NativeCurrencyKeys.USD }),
      {
        staleTime: Infinity,
      }
    );

    if (externalAsset) {
      const uniqueId = getUniqueId(externalAsset?.networks[chainId]?.address, chainId);
      newFavoritesMeta[uniqueId] = {
        ...externalAsset,
        chainId,
        network,
        address,
        networks: externalAsset.networks,
        mainnet_address: externalAsset?.networks[ChainId.mainnet]?.address,
        uniqueId,
        isVerified: true,
      };
    }
  });

  // Wait for all promises to resolve
  await promiseUtils.PromiseAllWithFails(fetchPromises);

  const ethIsFavorited = addresses.includes(ETH_ADDRESS);
  const wethIsFavorited = addresses.includes(WETH_ADDRESS);
  if (newFavoritesMeta) {
    const WETH_uniqueId = getUniqueId(WETH_ADDRESS, ChainId.mainnet);
    if (newFavoritesMeta[WETH_uniqueId] && ethIsFavorited) {
      const favorite = newFavoritesMeta[WETH_uniqueId];
      const uniqueId = getUniqueId(ETH_ADDRESS, ChainId.mainnet);
      newFavoritesMeta[uniqueId] = {
        ...favorite,
        address: ETH_ADDRESS,
        name: 'Ethereum',
        symbol: 'ETH',
        uniqueId,
        mainnet_address: ETH_ADDRESS,
        isNativeAsset: true,
        icon_url: 'https://rainbowme-res.cloudinary.com/image/upload/v1668565116/assets/ethereum/eth.png',
        networks: {
          [ChainId.mainnet]: {
            address: ETH_ADDRESS,
            decimals: 18,
          },
        },
      };
    }
    Object.entries(newFavoritesMeta).forEach(([uniqueId, favorite]) => {
      if (favorite.address !== WETH_ADDRESS || wethIsFavorited) {
        favoritesMetadata[uniqueId] = { ...favorite, favorite: true };
      }
    });
  }

  return favoritesMetadata;
}

/**
 * Gets persisted favorites data and refreshes metadata, initializing with defaults if none exist.
 */
export async function getFavorites() {
  let favorites = useFavoritesStore.getState().favorites || queryClient.getQueryData<Favorites>(favoritesQueryKey);

  const wethUniqueId = getUniqueId(WETH_ADDRESS, ChainId.mainnet);
  // If we're in test mode and the stored favorites don't include WETH, we should re-initialize.
  if (IS_TEST && favorites && !favorites[wethUniqueId]) {
    favorites = undefined;
  }

  // If favorites haven't ever been set, initialize with defaults
  if (!favorites) {
    const defaultFavorites = await fetchMetadata(DEFAULT_FAVORITES, ChainId.mainnet);
    const initialized = { ...defaultFavorites, ...useFavoritesStore.getState().favorites };
    useFavoritesStore.setState({ favorites: initialized });
    return initialized;
  }

  // Otherwise, refresh existing favorites
  const favoritesByNetwork = Object.values(favorites)
    .filter((token): token is RainbowToken => token.chainId !== SOLANA_CHAIN_ID)
    .reduce(
      (favoritesByChain, token) => {
        favoritesByChain[token.network as Network] ??= [];
        favoritesByChain[token.network as Network].push(token.address);
        return favoritesByChain;
      },
      {} as Record<Network, string[]>
    );

  const chainsIdByName = useBackendNetworksStore.getState().getChainsIdByName();

  try {
    const updatedMetadataByNetwork = await Promise.all(
      Object.entries(favoritesByNetwork).map(async ([network, networkFavorites]) =>
        fetchMetadata(networkFavorites, chainsIdByName[network as Network])
      )
    );

    // Merge with existing favorites data
    const newFavorites: Favorites = Object.assign({}, useFavoritesStore.getState().favorites ?? favorites, ...updatedMetadataByNetwork);
    useFavoritesStore.setState({ favorites: newFavorites });

    return newFavorites;
  } catch (error) {
    logger.error(new RainbowError('Failed to refresh favorites:', error));
    return favorites;
  }
}

export function determineFavoriteAddressAndChain(
  address: AddressOrEth,
  mainnetAddress: AddressOrEth | undefined,
  chainId: ChainId | undefined
) {
  if (!mainnetAddress) return { addressToFetch: address, chainToFetchOn: chainId ?? ChainId.mainnet };
  return {
    addressToFetch: mainnetAddress.toLowerCase() === ETH_ADDRESS ? ETH_ADDRESS : mainnetAddress,
    chainToFetchOn: ChainId.mainnet,
  };
}

/** Solana uses search metadata; the legacy EVM call retains its metadata fetch. */
export function toggleFavorite(token: SolanaFavoriteInput): Promise<void>;
export function toggleFavorite(address: string, chainId?: ChainId): Promise<void>;
export async function toggleFavorite(token: string | SolanaFavoriteInput, evmChainId = ChainId.mainnet) {
  const chainId = typeof token === 'string' ? evmChainId : token.chainId;
  const address = typeof token === 'string' ? (token.toLowerCase() as AddressOrEth) : token.address;
  const uniqueId = getUniqueId(address, chainId);
  const favorites = useFavoritesStore.getState().favorites || queryClient.getQueryData<Favorites>(favoritesQueryKey) || {};
  if (favorites[uniqueId]) {
    useFavoritesStore.setState({ favorites: omit(favorites, uniqueId) });
  } else {
    const metadata: Favorites =
      typeof token === 'string' ? await fetchMetadata([address], evmChainId) : { [uniqueId]: { ...token, uniqueId, favorite: true } };
    analytics.track(analytics.event.addFavoriteToken, {
      address,
      chainId,
      name: metadata[uniqueId].name,
      symbol: metadata[uniqueId].symbol,
    });
    useFavoritesStore.setState({ favorites: { ...(useFavoritesStore.getState().favorites ?? favorites), ...metadata } });
  }
}

export function useIsFavorite(address: string, chainId: SupportedChainId): boolean {
  return useFavoritesStore(
    state => !!state.favorites?.[getUniqueId(chainId === SOLANA_CHAIN_ID ? address : address.toLowerCase(), chainId)]
  );
}

export function useSolanaFavorites(): SolanaFavorite[] {
  return useFavoritesStore(
    state => Object.values(state.favorites ?? {}).filter((token): token is SolanaFavorite => token.chainId === SOLANA_CHAIN_ID),
    isEqual
  );
}

/**
 * Returns the EVM projection of persisted favorites for existing EVM consumers.
 */
export function useFavorites() {
  useQuery({
    queryFn: getFavorites,
    cacheTime: Infinity,
    keepPreviousData: true,
    notifyOnChangeProps: [],
    queryKey: favoritesQueryKey,
    refetchOnWindowFocus: false,
    staleTime: time.days(1),
  });

  const [favorites, favoritesMetadata] = useFavoritesStore(state => {
    const evm: Record<UniqueId, RainbowToken> = {};
    for (const [id, token] of Object.entries(state.favorites ?? {})) {
      if (token.chainId !== SOLANA_CHAIN_ID) evm[id as UniqueId] = token;
    }
    return [Object.keys(evm), evm] as const;
  }, isEqual);

  return {
    favorites,
    favoritesMetadata,
  };
}
