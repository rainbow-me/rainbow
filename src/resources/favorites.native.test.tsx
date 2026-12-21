import React, { act } from 'react';

import { address } from '@solana/addresses';
import { type BaseStoreOptions, type createBaseStore, type StateCreator } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, assert, beforeEach, expect, it, vi } from 'vitest';

import { getUniqueId } from '@/entities/assetId';
import { type RainbowToken } from '@/entities/tokens';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { getFavoriteAssets, getFavorites, getSavedFavoriteId, toggleFavorite, useFavorites } from './favorites';

type State = { favorites: Record<string, RainbowToken> | undefined };
const mocks = vi.hoisted(() => ({
  store: undefined as unknown as ReturnType<typeof createBaseStore<State>>,
  fetch: vi.fn(),
}));
vi.mock('@storesjs/stores', async original => {
  const stores = await original<typeof import('@storesjs/stores')>();
  return {
    ...stores,
    createBaseStore: <S,>(initializer: StateCreator<S>, options?: BaseStoreOptions<S>) => {
      const store = stores.createBaseStore(initializer, options);
      if (options?.storageKey === 'favoritedTokens') mocks.store = store as unknown as typeof mocks.store;
      return store;
    },
  };
});
vi.mock('@/env', () => ({ IS_TEST: false, IS_DEV: false, IS_PROD: false }));
vi.mock('@/analytics', () => ({ analytics: { event: { addFavoriteToken: 'add_favorite_token' }, track: vi.fn() } }));
vi.mock('@tanstack/react-query', () => ({ useQuery: vi.fn() }));
vi.mock('@/react-query', () => ({
  createQueryKey: (key: string) => [key],
  queryClient: { getQueryData: () => undefined, fetchQuery: (_: unknown, fetcher: () => unknown) => fetcher() },
}));
vi.mock('./assets/externalAssetsQuery', () => ({ externalTokenQueryKey: () => ['external'], fetchExternalToken: mocks.fetch }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      getChainsNativeAsset: () => ({}),
      getChainsName: () => ({ 1: 'mainnet', 8453: 'base', [SOLANA_CHAIN_ID]: 'solana' }),
    }),
  },
}));
vi.mock('@/utils/promise', () => ({ default: { PromiseAllWithFails: (promises: Promise<unknown>[]) => Promise.allSettled(promises) } }));

const mainnetAddress = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const baseAddress = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const mint = address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
const mainnet: RainbowToken = {
  address: mainnetAddress,
  chainId: 1,
  uniqueId: getUniqueId(mainnetAddress, 1),
  mainnetAddress,
  name: 'USD Coin',
  symbol: 'USDC',
  decimals: 6,
  isNativeAsset: false,
  networks: {
    1: { address: mainnetAddress, decimals: 6 },
    8453: { address: baseAddress, decimals: 6 },
    [SOLANA_CHAIN_ID]: { address: mint, decimals: 6 },
  },
};
const base: RainbowToken = { ...mainnet, address: baseAddress, chainId: 8453, uniqueId: getUniqueId(baseAddress, 8453) };
// Some callers carry deployment mappings without the derived mainnetAddress field.
const solana: RainbowToken = {
  ...mainnet,
  address: mint,
  chainId: SOLANA_CHAIN_ID,
  uniqueId: getUniqueId(mint, SOLANA_CHAIN_ID),
  mainnetAddress: undefined,
};
const deployments = [mainnet, base, solana];
const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
let membership: boolean[];
function Membership() {
  const { favoritesMetadata } = useFavorites();
  membership = deployments.map(token => getSavedFavoriteId(token, favoritesMetadata) !== undefined);
  return null;
}

function PairMembership({ tokens }: { tokens: [RainbowToken, RainbowToken] }) {
  const { favoritesMetadata } = useFavorites();
  membership = tokens.map(token => getSavedFavoriteId(token, favoritesMetadata) !== undefined);
  return null;
}

beforeEach(() => {
  mocks.store.setState({ favorites: {} });
  mocks.store.persist?.clearStorage();
  mocks.fetch.mockReset();
  mocks.fetch.mockImplementation(async ({ chainId }) => deployments.find(token => token.chainId === chainId));
  act(() => renderer.render(<Membership />, 154, undefined, undefined));
});
afterEach(() => {
  act(() => renderer.unmountComponentAtNode(154));
});

it.each([base, solana])('shares favorite membership across deployments when added on $chainId', async selected => {
  expect(membership).toEqual([false, false, false]);
  await act(async () => toggleFavorite(selected));

  expect(membership).toEqual([true, true, true]);
  expect(mocks.fetch).toHaveBeenCalledWith({ address: mainnetAddress, chainId: 1, currency: 'USD' });
  const favorites = mocks.store.getState().favorites;
  assert(favorites);
  expect(Object.keys(favorites)).toEqual([mainnet.uniqueId]);
  const projected = getFavoriteAssets(favorites);
  expect(projected.map(token => token.uniqueId)).toEqual(deployments.map(token => token.uniqueId));
  expect(projected[2].address).toBe(mint);

  await act(async () => {
    await getFavorites();
  });
  expect(membership).toEqual([true, true, true]);
  expect(Object.keys(mocks.store.getState().favorites ?? {})).toEqual([mainnet.uniqueId]);

  const otherDeployment = projected.find(token => token.chainId === (selected.chainId === SOLANA_CHAIN_ID ? 8453 : SOLANA_CHAIN_ID));
  assert(otherDeployment);
  mocks.fetch.mockClear();
  await act(async () => toggleFavorite(otherDeployment));
  expect(membership).toEqual([false, false, false]);
  expect(mocks.store.getState().favorites).toEqual({});
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it.each([8453, SOLANA_CHAIN_ID])('finds a mapped favorite without an Ethereum deployment when added on %s', async chainId => {
  const networks: RainbowToken['networks'] = {
    8453: { address: baseAddress, decimals: 6 },
    [SOLANA_CHAIN_ID]: { address: mint, decimals: 6 },
  };
  const tokens: [RainbowToken, RainbowToken] = [
    { ...base, mainnetAddress: undefined, networks },
    { ...solana, networks },
  ];
  const selected = tokens.find(token => token.chainId === chainId);
  const other = tokens.find(token => token.chainId !== chainId);
  assert(selected && other);
  mocks.fetch.mockImplementation(async ({ chainId }) => tokens.find(token => token.chainId === chainId));
  act(() => renderer.render(<PairMembership tokens={tokens} />, 154, undefined, undefined));
  expect(membership).toEqual([false, false]);

  await act(async () => toggleFavorite(selected));
  expect(membership).toEqual([true, true]);
  const favorites = mocks.store.getState().favorites;
  assert(favorites);
  expect(Object.keys(favorites)).toEqual([selected.uniqueId]);
  expect(getFavoriteAssets(favorites).map(token => token.uniqueId)).toEqual(tokens.map(token => token.uniqueId));

  mocks.fetch.mockClear();
  await act(async () => toggleFavorite(other));
  expect(membership).toEqual([false, false]);
  expect(mocks.store.getState().favorites).toEqual({});
  expect(mocks.fetch).not.toHaveBeenCalled();
});
