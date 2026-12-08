import { createBaseStore } from '@storesjs/stores';
import { useQuery } from '@tanstack/react-query';
import { omit } from 'lodash';
import isEqual from 'react-fast-compare';

import { type AddressOrEth, type SupportedAssetAddress, type UniqueId } from '@/__swaps__/types/assets';
import { analytics } from '@/analytics';
import { getUniqueId } from '@/entities/assetId';
import type { RainbowToken } from '@/entities/tokens';
import { NativeCurrencyKeys } from '@/features/currency/types';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { time } from '@/framework/core/utils/time';
import { logger, RainbowError } from '@/logger';
import { createQueryKey, queryClient } from '@/react-query';
import { ETH_ADDRESS, USDC_ADDRESS, WBTC_ADDRESS, WETH_ADDRESS } from '@/references/constants';
import promiseUtils from '@/utils/promise';

import { externalTokenQueryKey, fetchExternalToken } from './assets/externalAssetsQuery';

export const favoritesQueryKey = createQueryKey('favorites', {}, { persisterVersion: 4 });

const DEFAULT_FAVORITES: { addresses: SupportedAssetAddress[]; chainId: SupportedChainId }[] = [
  { addresses: [ETH_ADDRESS, WBTC_ADDRESS, USDC_ADDRESS], chainId: ChainId.mainnet },
  { addresses: [NATIVE_SOL_ADDRESS], chainId: SOLANA_CHAIN_ID },
];

type Favorites = Record<UniqueId, RainbowToken>;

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
async function fetchMetadata(addresses: SupportedAssetAddress[], chainId: SupportedChainId = ChainId.mainnet) {
  const favoritesMetadata: Record<UniqueId, RainbowToken> = {};
  const newFavoritesMeta: Record<UniqueId, RainbowToken> = {};
  const network = chainId === SOLANA_CHAIN_ID ? 'solana' : useBackendNetworksStore.getState().getChainsName()[chainId];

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
        mainnetAddress: externalAsset?.networks[ChainId.mainnet]?.address,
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
        mainnetAddress: ETH_ADDRESS,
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
  const favorites = useFavoritesStore.getState().favorites || queryClient.getQueryData<Favorites>(favoritesQueryKey);

  // If favorites haven't ever been set, initialize with defaults
  if (!favorites) {
    const defaultFavorites = await Promise.all(DEFAULT_FAVORITES.map(({ addresses, chainId }) => fetchMetadata(addresses, chainId)));
    const initialized = Object.assign({}, ...defaultFavorites, useFavoritesStore.getState().favorites) as Favorites;
    useFavoritesStore.setState({ favorites: initialized });
    return initialized;
  }

  // Otherwise, refresh existing favorites
  const favoritesByChain = new Map<ChainId, SupportedAssetAddress[]>();
  for (const token of Object.values(favorites)) {
    if (token.chainId === SOLANA_CHAIN_ID) continue;
    const addresses = favoritesByChain.get(token.chainId) ?? [];
    addresses.push(token.address);
    favoritesByChain.set(token.chainId, addresses);
  }

  try {
    const updatedMetadataByNetwork = await Promise.all(
      Array.from(favoritesByChain, ([chainId, addresses]) => fetchMetadata(addresses, chainId))
    );

    // Merge with existing favorites data
    const newFavorites = { ...(useFavoritesStore.getState().favorites ?? favorites) };
    for (const metadata of updatedMetadataByNetwork) {
      for (const [id, token] of Object.entries(metadata)) {
        const existing = newFavorites[id];
        if (existing) newFavorites[id] = { ...token, networks: { ...existing.networks, ...token.networks } };
      }
    }
    useFavoritesStore.setState({ favorites: newFavorites });

    return newFavorites;
  } catch (error) {
    logger.error(new RainbowError('Failed to refresh favorites:', error));
    return favorites;
  }
}

export function determineFavoriteAddressAndChain(
  address: SupportedAssetAddress,
  mainnetAddress: AddressOrEth | undefined,
  chainId: SupportedChainId
) {
  if (chainId === SOLANA_CHAIN_ID) return { addressToFetch: address, chainToFetchOn: chainId };
  return {
    addressToFetch: (mainnetAddress || address).toLowerCase() as AddressOrEth,
    chainToFetchOn: mainnetAddress ? ChainId.mainnet : chainId,
  };
}

/** Identity, metadata loading and casing are handled here for every favorite caller. */
export async function toggleFavorite(asset: RainbowToken) {
  const { addressToFetch: address, chainToFetchOn: chainId } = determineFavoriteAddressAndChain(
    asset.address,
    asset.mainnetAddress ?? asset.mainnet_address,
    asset.chainId
  );
  const uniqueId = getUniqueId(address, chainId);
  const favorites = useFavoritesStore.getState().favorites || queryClient.getQueryData<Favorites>(favoritesQueryKey) || {};
  if (favorites[uniqueId]) {
    useFavoritesStore.setState({ favorites: omit(favorites, uniqueId) });
    return;
  }
  const metadata: Favorites =
    chainId === SOLANA_CHAIN_ID
      ? {
          [uniqueId]: {
            address,
            chainId,
            uniqueId,
            favorite: true,
            network: 'solana',
            name: asset.name,
            symbol: asset.symbol,
            decimals: asset.decimals,
            icon_url: asset.icon_url,
            isVerified: asset.isVerified,
            isNativeAsset: asset.isNativeAsset,
            networks: { [chainId]: { address, decimals: asset.decimals } },
          },
        }
      : await fetchMetadata([address], chainId);
  const favorite = metadata[uniqueId];
  // The metadata endpoint can return no token; never persist an incomplete favorite.
  if (!favorite) return;
  // Retain the selected deployment even when canonical metadata only describes mainnet.
  favorite.networks = {
    ...favorite.networks,
    [asset.chainId]: {
      address: asset.chainId === SOLANA_CHAIN_ID ? asset.address : asset.address.toLowerCase(),
      decimals: asset.decimals,
    },
  };
  analytics.track(analytics.event.addFavoriteToken, {
    address,
    chainId,
    name: favorite.name,
    symbol: favorite.symbol,
  });
  useFavoritesStore.setState({ favorites: { ...(useFavoritesStore.getState().favorites ?? favorites), ...metadata } });
}

export function useIsFavorite(asset: Pick<RainbowToken, 'address' | 'mainnetAddress' | 'mainnet_address' | 'chainId'>): boolean {
  const { addressToFetch, chainToFetchOn } = determineFavoriteAddressAndChain(
    asset.address,
    asset.mainnetAddress ?? asset.mainnet_address,
    asset.chainId
  );
  return useFavoritesStore(state => !!state.favorites?.[getUniqueId(addressToFetch, chainToFetchOn)]);
}

/** A stored favorite can have multiple selectable deployments; never replace its canonical record. */
export function getFavoriteAssets(favorites: Favorites, chainId?: SupportedChainId): RainbowToken[] {
  const assets: RainbowToken[] = [];
  for (const token of Object.values(favorites)) {
    for (const [networkId, deployment] of Object.entries(token.networks ?? {})) {
      const deploymentChainId = Number(networkId) as SupportedChainId;
      if (!deployment || (chainId !== undefined && deploymentChainId !== chainId)) continue;
      const address = deploymentChainId === SOLANA_CHAIN_ID ? deployment.address : (deployment.address.toLowerCase() as AddressOrEth);
      assets.push({
        ...token,
        mainnetAddress: token.mainnetAddress ?? token.mainnet_address,
        address: address as SupportedAssetAddress,
        chainId: deploymentChainId,
        decimals: deployment.decimals,
        uniqueId: getUniqueId(address, deploymentChainId),
      });
    }
  }
  return assets;
}

/**
 * Returns all persisted favorites. Consumers select deployments for their supported chains.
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

  const [favorites, favoritesMetadata] = useFavoritesStore(
    state => [Object.keys(state.favorites ?? {}), state.favorites ?? {}] as const,
    isEqual
  );

  return {
    favorites,
    favoritesMetadata,
  };
}
