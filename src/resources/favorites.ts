import { createBaseStore } from '@storesjs/stores';
import { useQuery } from '@tanstack/react-query';
import { omit } from 'lodash';
import isEqual from 'react-fast-compare';

import { type AddressOrEth, type AssetAddress, type SupportedAssetAddress, type UniqueId } from '@/__swaps__/types/assets';
import { analytics } from '@/analytics';
import { getUniqueId } from '@/entities/assetId';
import { getEvmAssetNetwork } from '@/entities/assetNetworks';
import type { RainbowToken } from '@/entities/tokens';
import { IS_TEST } from '@/env';
import { NativeCurrencyKeys } from '@/features/currency/types';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { time } from '@/framework/core/utils/time';
import { isNativeAsset } from '@/handlers/assets';
import { logger, RainbowError } from '@/logger';
import { createQueryKey, queryClient } from '@/react-query';
import { ETH_ADDRESS, USDC_ADDRESS, WBTC_ADDRESS, WETH_ADDRESS } from '@/references/constants';
import promiseUtils from '@/utils/promise';

import { externalTokenQueryKey, fetchExternalToken } from './assets/externalAssetsQuery';

export const favoritesQueryKey = createQueryKey('favorites', {}, { persisterVersion: 4 });

const DEFAULT_FAVORITES: AddressOrEth[] = [ETH_ADDRESS, WBTC_ADDRESS, USDC_ADDRESS];
// Keep WETH directly selectable in the wrap/unwrap E2E flow.
const TEST_DEFAULT_FAVORITES: AddressOrEth[] = [...DEFAULT_FAVORITES, WETH_ADDRESS];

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
        networks: newFavoritesMeta[uniqueId]?.networks ?? {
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
    const defaultFavorites = await fetchMetadata(IS_TEST ? TEST_DEFAULT_FAVORITES : DEFAULT_FAVORITES, ChainId.mainnet);
    const initialized = { ...defaultFavorites, ...useFavoritesStore.getState().favorites };
    useFavoritesStore.setState({ favorites: initialized });
    return initialized;
  }

  // Otherwise, refresh existing favorites
  const favoritesByChain = new Map<SupportedChainId, SupportedAssetAddress[]>();
  for (const token of Object.values(favorites)) {
    const addresses = favoritesByChain.get(token.chainId) ?? [];
    addresses.push(token.address);
    favoritesByChain.set(token.chainId, addresses);
  }

  try {
    const updatedMetadataByChain = await Promise.all(
      Array.from(favoritesByChain, ([chainId, addresses]) => fetchMetadata(addresses, chainId))
    );

    // Refresh metadata only for favorites that are still saved.
    const newFavorites = { ...(useFavoritesStore.getState().favorites ?? favorites) };
    for (const metadata of updatedMetadataByChain) {
      for (const [id, token] of Object.entries(metadata)) {
        if (newFavorites[id]) newFavorites[id] = token;
      }
    }
    useFavoritesStore.setState({ favorites: newFavorites });

    return newFavorites;
  } catch (error) {
    logger.error(new RainbowError('Failed to refresh favorites:', error));
    return favorites;
  }
}

type FavoriteIdentity = Pick<RainbowToken, 'address' | 'chainId' | 'mainnetAddress' | 'mainnet_address' | 'networks'>;

export function determineFavoriteAddressAndChain(asset: FavoriteIdentity) {
  const mainnetAddress = asset.mainnetAddress || asset.mainnet_address || getEvmAssetNetwork(asset.networks, ChainId.mainnet)?.address;
  const address = mainnetAddress || asset.address;
  const chainId = mainnetAddress ? ChainId.mainnet : asset.chainId;
  return {
    addressToFetch: chainId === SOLANA_CHAIN_ID ? address : (address.toLowerCase() as AddressOrEth),
    chainToFetchOn: chainId,
  };
}

export function getSavedFavoriteId(asset: FavoriteIdentity, favorites: Favorites | undefined): UniqueId | undefined {
  if (!favorites) return undefined;
  const { addressToFetch, chainToFetchOn } = determineFavoriteAddressAndChain(asset);
  const canonicalId = getUniqueId(addressToFetch, chainToFetchOn);
  if (favorites[canonicalId]) return canonicalId;

  // Related deployments can share a favorite even without an Ethereum mainnet mapping.
  const deploymentId = getUniqueId(asset.address, asset.chainId);
  for (const [id, favorite] of Object.entries(favorites)) {
    const deployment = favorite.networks?.[asset.chainId];
    if (deployment && getUniqueId(deployment.address, asset.chainId) === deploymentId) return id;
  }
  return undefined;
}

/** Returns the new membership after updating the store, or undefined if adding fails. */
export async function toggleFavorite(asset: RainbowToken) {
  const favorites = useFavoritesStore.getState().favorites || queryClient.getQueryData<Favorites>(favoritesQueryKey) || {};
  // Earlier builds could save linked deployments as separate favorites, so remove every match.
  let remaining = favorites;
  for (let id = getSavedFavoriteId(asset, remaining); id !== undefined; id = getSavedFavoriteId(asset, remaining)) {
    remaining = omit(remaining, id);
  }
  if (remaining !== favorites) {
    useFavoritesStore.setState({ favorites: remaining });
    return false;
  }
  const { addressToFetch: address, chainToFetchOn: chainId } = determineFavoriteAddressAndChain(asset);
  const uniqueId = getUniqueId(address, chainId);
  try {
    const metadata = await fetchMetadata([address], chainId);
    const favorite = metadata[uniqueId];
    const current = useFavoritesStore.getState().favorites ?? favorites;
    // A linked record may not list the tapped deployment, or may have been saved while this metadata was loading.
    const linkedId = getSavedFavoriteId(favorite, current);
    if (linkedId !== undefined) {
      const linked = current[linkedId];
      useFavoritesStore.setState({
        favorites: { ...current, [linkedId]: { ...linked, networks: { ...linked.networks, ...favorite.networks } } },
      });
      return true;
    }
    analytics.track(analytics.event.addFavoriteToken, {
      address,
      chainId,
      name: favorite.name,
      symbol: favorite.symbol,
    });
    useFavoritesStore.setState({ favorites: { ...current, ...metadata } });
    return true;
  } catch (error) {
    logger.error(new RainbowError('Failed to add favorite:', error));
  }
}

type FavoriteAsset<C extends SupportedChainId> = RainbowToken<C> &
  Required<Pick<RainbowToken, 'highLiquidity' | 'isRainbowCurated' | 'isVerified' | 'networks'>>;

/** Projects saved favorites onto their deployment on `chainId`; never replace the canonical saved record with the result. */
export function getFavoriteAssets<C extends SupportedChainId>(favorites: Favorites, chainId: C): FavoriteAsset<C>[] {
  const network = useBackendNetworksStore.getState().getChainsName()[chainId];
  const assets = new Map<UniqueId, FavoriteAsset<C>>();
  for (const token of Object.values(favorites)) {
    const deployment = token.networks?.[chainId];
    if (!token.networks || !deployment) continue;
    const address = (chainId === SOLANA_CHAIN_ID ? deployment.address : deployment.address.toLowerCase()) as AssetAddress<C>;
    const uniqueId = getUniqueId(address, chainId);
    if (assets.has(uniqueId)) continue;
    assets.set(uniqueId, {
      ...token,
      address,
      chainId,
      decimals: deployment.decimals,
      highLiquidity: token.highLiquidity ?? false,
      isNativeAsset: isNativeAsset(address, chainId),
      isRainbowCurated: token.isRainbowCurated ?? false,
      isVerified: token.isVerified ?? false,
      mainnetAddress: getEvmAssetNetwork(token.networks, ChainId.mainnet)?.address || token.mainnetAddress || token.mainnet_address,
      network,
      networks: token.networks,
      uniqueId,
    });
  }
  return [...assets.values()];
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
