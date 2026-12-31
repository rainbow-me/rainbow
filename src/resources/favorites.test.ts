import { address } from '@solana/addresses';
import { type BaseStoreOptions, type createBaseStore, type StateCreator } from '@storesjs/stores';
import { zeroAddress } from 'viem';
import { beforeEach, expect, expectTypeOf, it, vi } from 'vitest';

import { type AddressOrEth } from '@/__swaps__/types/assets';
import { type RainbowToken } from '@/entities/tokens';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SolanaAddress } from '@/features/solana/core/address';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { DAI_ADDRESS, ETH_ADDRESS, SOCKS_ADDRESS, USDC_ADDRESS, WBTC_ADDRESS, WETH_ADDRESS } from '@/references/constants';

import { determineFavoriteAddressAndChain, getFavoriteAssets, getFavorites, getSavedFavoriteId, toggleFavorite } from './favorites';

type State = { favorites: Record<string, RainbowToken> | undefined };
const mocks = vi.hoisted(() => ({
  store: undefined as unknown as ReturnType<typeof createBaseStore<State>>,
  fetch: vi.fn(),
  isTest: true,
  legacy: undefined as State['favorites'],
}));
vi.mock('@storesjs/stores', async original => {
  const stores = await original<typeof import('@storesjs/stores')>();
  return {
    ...stores,
    createBaseStore: <S>(initializer: StateCreator<S>, options?: BaseStoreOptions<S>) => {
      const store = stores.createBaseStore(initializer, options);
      if (options?.storageKey === 'favoritedTokens') mocks.store = store as unknown as typeof mocks.store;
      return store;
    },
  };
});
vi.mock('@/env', () => ({
  get IS_TEST() {
    return mocks.isTest;
  },
  IS_DEV: false,
  IS_PROD: false,
}));
vi.mock('@/analytics', () => ({ analytics: { event: { addFavoriteToken: 'add_favorite_token' }, track: vi.fn() } }));
vi.mock('@tanstack/react-query', () => ({ useQuery: vi.fn() }));
vi.mock('@/react-query', () => ({
  createQueryKey: (key: string) => [key],
  queryClient: { getQueryData: () => mocks.legacy, fetchQuery: (_: unknown, fetcher: () => unknown) => fetcher() },
}));
vi.mock('./assets/externalAssetsQuery', () => ({ externalTokenQueryKey: () => ['external'], fetchExternalToken: mocks.fetch }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      getChainsNativeAsset: () => ({
        1: { address: 'eth' },
        56: { address: 'bnb' },
        8453: { address: '0x0000000000000000000000000000000000000000' },
      }),
      getChainsName: () => ({ 1: 'mainnet', 8453: 'base', [SOLANA_CHAIN_ID]: 'solana' }),
      getChainsIdByName: () => ({ mainnet: 1, base: 8453 }),
    }),
  },
}));
vi.mock('@/utils/promise', () => ({ default: { PromiseAllWithFails: (promises: Promise<unknown>[]) => Promise.allSettled(promises) } }));

const mint = address('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
const input = {
  address: mint,
  uniqueId: `${mint}_${SOLANA_CHAIN_ID}`,
  chainId: SOLANA_CHAIN_ID,
  name: 'Bonk',
  symbol: 'BONK',
  decimals: 5,
  icon_url: 'https://example.com/bonk.png',
  isNativeAsset: false,
} as const;
const sol: RainbowToken = {
  ...input,
  name: 'Bonk metadata',
  icon_url: 'https://example.com/refreshed-bonk.png',
  networks: { [SOLANA_CHAIN_ID]: { address: mint, decimals: 5 } },
};
const solKey = `${mint}_${SOLANA_CHAIN_ID}`;
const evmAddress = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const evmKey = `${evmAddress.toLowerCase()}_1`;
const evm: RainbowToken = {
  address: evmAddress.toLowerCase() as AddressOrEth,
  chainId: 1,
  name: 'USD Coin',
  symbol: 'USDC',
  decimals: 6,
  network: 'mainnet',
  uniqueId: evmKey,
  favorite: true,
  networks: { 1: { address: evmAddress.toLowerCase() as AddressOrEth, decimals: 6 } },
};

beforeEach(() => {
  mocks.isTest = true;
  mocks.legacy = undefined;
  mocks.store.setState({ favorites: {} });
  if (!mocks.store.persist) throw new Error('Missing favorites persistence');
  mocks.store.persist.clearStorage();
  mocks.fetch.mockReset();
  mocks.fetch.mockImplementation(async ({ chainId }) => (chainId === SOLANA_CHAIN_ID ? sol : evm));
});

it.each([false, true])('adds WETH to initial defaults only when test mode is enabled: %s', async isTest => {
  mocks.isTest = isTest;
  mocks.store.setState({ favorites: undefined });
  mocks.fetch.mockImplementation(async ({ address }: { address: AddressOrEth }) => ({
    ...evm,
    address,
    networks: { 1: { address, decimals: 18 } },
  }));

  const favorites = await getFavorites();
  const defaults = isTest ? [ETH_ADDRESS, WBTC_ADDRESS, USDC_ADDRESS, WETH_ADDRESS] : [ETH_ADDRESS, WBTC_ADDRESS, USDC_ADDRESS];
  expect(mocks.fetch.mock.calls.map(([params]) => params.address)).toEqual(defaults);
  expect(Object.keys(favorites).sort()).toEqual(defaults.map(address => `${address}_1`).sort());
});

it('retains existing DAI and SOCKS favorites when refreshing', async () => {
  const favorites = Object.fromEntries(
    ([DAI_ADDRESS, SOCKS_ADDRESS] as const).map(address => {
      const uniqueId = `${address}_1`;
      return [uniqueId, { ...evm, address, uniqueId, networks: { 1: { address, decimals: 18 } } }];
    })
  );
  mocks.store.setState({ favorites });
  mocks.fetch.mockImplementation(async ({ address }: { address: AddressOrEth }) => favorites[`${address}_1`]);

  expect(Object.keys(await getFavorites()).sort()).toEqual(Object.keys(favorites).sort());
});

it('keeps deliberately empty favorites empty in test mode', async () => {
  expect(await getFavorites()).toEqual({});
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it('toggles Solana using shared metadata and exact address_chainId keys', async () => {
  await toggleFavorite(input);
  expect(mocks.store.getState().favorites?.[solKey]).toMatchObject({
    ...sol,
    uniqueId: solKey,
    favorite: true,
    networks: { [SOLANA_CHAIN_ID]: { address: mint, decimals: 5 } },
  });
  expect(mocks.fetch).toHaveBeenCalledWith({ address: mint, chainId: SOLANA_CHAIN_ID, currency: 'USD' });
  await toggleFavorite(input);
  expect(mocks.store.getState().favorites).toEqual({});
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
});

it('keeps legacy EVM keys and metadata while normalizing EVM addresses', async () => {
  await toggleFavorite({ ...evm, address: evmAddress });
  expect(mocks.fetch).toHaveBeenCalledWith({ address: evmAddress.toLowerCase(), chainId: 1, currency: 'USD' });
  expect(mocks.store.getState().favorites?.[evmKey]).toMatchObject({ address: evmAddress.toLowerCase(), favorite: true });
  await toggleFavorite({ ...evm, address: evmAddress.toUpperCase() as typeof evmAddress });
  expect(mocks.store.getState().favorites).toEqual({});
});

it('preserves a Solana favorite added during refresh and refreshes both chains through shared metadata', async () => {
  mocks.store.setState({ favorites: { [evmKey]: evm } });
  let resolve!: (token: RainbowToken) => void;
  mocks.fetch.mockImplementation(({ chainId }) =>
    chainId === SOLANA_CHAIN_ID
      ? Promise.resolve(sol)
      : new Promise<RainbowToken>(done => {
          resolve = done;
        })
  );
  const refresh = getFavorites();
  await toggleFavorite(input);
  resolve(evm);
  await refresh;
  expect(Object.keys(mocks.store.getState().favorites ?? {})).toEqual(expect.arrayContaining([evmKey, solKey]));
  mocks.fetch.mockClear();
  mocks.fetch.mockImplementation(async ({ chainId }) => (chainId === SOLANA_CHAIN_ID ? sol : evm));
  await getFavorites();
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
  expect(mocks.fetch).toHaveBeenCalledWith({ address: evm.address, chainId: 1, currency: 'USD' });
  expect(mocks.fetch).toHaveBeenCalledWith({ address: mint, chainId: SOLANA_CHAIN_ID, currency: 'USD' });
});

it('preserves a Solana favorite added while an EVM favorite is loading', async () => {
  let resolve!: (token: RainbowToken) => void;
  mocks.fetch.mockImplementation(({ chainId }) =>
    chainId === SOLANA_CHAIN_ID
      ? Promise.resolve(sol)
      : new Promise<RainbowToken>(done => {
          resolve = done;
        })
  );
  const add = toggleFavorite({ ...evm, address: evmAddress });
  await toggleFavorite(input);
  resolve(evm);
  await add;
  expect(Object.keys(mocks.store.getState().favorites ?? {})).toEqual(expect.arrayContaining([evmKey, solKey]));
});

it('round-trips mixed favorites through the existing persistence and retains legacy records without migration', async () => {
  mocks.store.setState({ favorites: undefined });
  mocks.legacy = { [evmKey]: evm };
  await toggleFavorite(input);
  const persist = mocks.store.persist;
  if (!persist) throw new Error('Missing favorites persistence');
  const { name, storage, version } = persist.getOptions();
  if (!name || !storage) throw new Error('Missing favorites persistence');
  const saved = await storage.getItem(name);
  expect(saved?.state.favorites).toMatchObject({ [evmKey]: evm, [solKey]: { address: mint } });
  if (!saved) throw new Error('Favorites were not persisted');
  mocks.store.setState({ favorites: {} });
  await storage.setItem(name, { ...mocks.store.getState(), ...saved.state }, version);
  await persist.rehydrate();
  expect(mocks.store.getState().favorites).toEqual(saved.state.favorites);
});

it('preserves canonical EVM favorites and chain-local tokens without a mainnet mapping', () => {
  expect(determineFavoriteAddressAndChain({ address: zeroAddress, mainnetAddress: 'eth', chainId: 8453 })).toEqual({
    addressToFetch: 'eth',
    chainToFetchOn: 1,
  });
  expect(determineFavoriteAddressAndChain({ address: evmAddress, chainId: 8453 })).toEqual({
    addressToFetch: evmAddress.toLowerCase(),
    chainToFetchOn: 8453,
  });
  expect(determineFavoriteAddressAndChain(sol)).toEqual({ addressToFetch: mint, chainToFetchOn: SOLANA_CHAIN_ID });
});

it('does not restore a Solana favorite removed while an EVM refresh is pending', async () => {
  mocks.store.setState({ favorites: { [evmKey]: evm } });
  await toggleFavorite(input);
  let resolve!: (token: RainbowToken) => void;
  mocks.fetch.mockImplementation(({ chainId }) =>
    chainId === SOLANA_CHAIN_ID
      ? Promise.resolve(sol)
      : new Promise<RainbowToken>(done => {
          resolve = done;
        })
  );
  const refresh = getFavorites();
  await toggleFavorite(input);
  resolve(evm);
  await refresh;
  expect(mocks.store.getState().favorites?.[solKey]).toBeUndefined();
  expect(mocks.store.getState().favorites?.[evmKey]).toMatchObject(evm);
});

it('uses backend deployment mappings under the shared EVM identity across refreshes', async () => {
  const base = {
    ...evm,
    address: '0x1234' as const,
    chainId: 8453 as const,
    mainnetAddress: evmAddress as typeof evmAddress,
    decimals: 18,
  };
  const networks = { ...evm.networks, 8453: { address: base.address, decimals: base.decimals } };
  mocks.fetch.mockResolvedValue({ ...evm, networks });
  await toggleFavorite(base);
  expect(mocks.store.getState().favorites?.[evmKey].networks).toEqual(networks);
  expect(mocks.fetch).toHaveBeenCalledWith({ address: evmAddress.toLowerCase(), chainId: 1, currency: 'USD' });
  await getFavorites();
  const records = mocks.store.getState().favorites ?? {};
  expect(Object.keys(records)).toEqual([evmKey]);
  expect(getFavoriteAssets(records, 8453)).toMatchObject([{ address: '0x1234', chainId: 8453, decimals: 18, uniqueId: '0x1234_8453' }]);
  expect(getFavoriteAssets(records, 1)).toMatchObject([{ address: evm.address, chainId: 1, decimals: 6 }]);
});
it('does not resurrect an EVM favorite removed during metadata refresh', async () => {
  mocks.store.setState({ favorites: { [evmKey]: evm } });
  let resolve!: (token: RainbowToken) => void;
  mocks.fetch.mockImplementation(({ chainId }) =>
    chainId === SOLANA_CHAIN_ID
      ? Promise.resolve(sol)
      : new Promise<RainbowToken>(done => {
          resolve = done;
        })
  );
  const refresh = getFavorites();
  await toggleFavorite({ ...evm, address: evmAddress });
  resolve(evm);
  await refresh;
  expect(mocks.store.getState().favorites).toEqual({});
});
it.each([evm, sol])('preserves existing favorites when adding fails on $chainId', async asset => {
  const existing = asset.chainId === SOLANA_CHAIN_ID ? evm : sol;
  mocks.store.setState({ favorites: { [existing.uniqueId]: existing } });
  mocks.fetch.mockRejectedValue(new Error('Metadata request failed'));
  await toggleFavorite(asset);
  expect(mocks.store.getState().favorites).toEqual({ [existing.uniqueId]: existing });
});

it('shares favorite and unfavorite status across Base ETH and Ethereum ETH', async () => {
  const eth: RainbowToken = {
    ...evm,
    address: 'eth' as const,
    uniqueId: 'eth_1',
    name: 'Ethereum',
    symbol: 'ETH',
    decimals: 18,
    isNativeAsset: true,
    networks: { 1: { address: 'eth', decimals: 18 }, 8453: { address: zeroAddress, decimals: 18 } },
  };
  const baseEth: RainbowToken = { ...eth, address: zeroAddress, chainId: 8453, uniqueId: `${zeroAddress}_8453`, mainnetAddress: 'eth' };
  mocks.fetch.mockResolvedValue(eth);
  await toggleFavorite(baseEth);
  const records = mocks.store.getState().favorites ?? {};
  expect(Object.keys(records)).toEqual(['eth_1']);
  expect(getFavoriteAssets(records, 1)).toMatchObject([{ address: 'eth', uniqueId: 'eth_1', isNativeAsset: true }]);
  expect(getFavoriteAssets(records, 8453)).toMatchObject([{ address: zeroAddress, uniqueId: baseEth.uniqueId, isNativeAsset: true }]);
  expect(getFavoriteAssets(records, SOLANA_CHAIN_ID)).toEqual([]);

  await toggleFavorite(baseEth);
  expect(mocks.store.getState().favorites).toEqual({});
});

it('only expands network mappings present on a shared RainbowToken', () => {
  expect(getFavoriteAssets({ [evmKey]: { ...evm, networks: undefined } }, 1)).toEqual([]);
  expect(getFavoriteAssets({ [evmKey]: evm }, 8453)).toEqual([]);
});

it('refreshes EVM metadata by chain ID when the token has no legacy network name', async () => {
  mocks.store.setState({ favorites: { [evmKey]: { ...evm, network: undefined } } });
  await getFavorites();
  expect(mocks.fetch).toHaveBeenCalledWith({ address: evm.address, chainId: evm.chainId, currency: 'USD' });
});

it('projects and removes a legacy canonical favorite without migrating its saved key', async () => {
  const legacy: RainbowToken = {
    ...evm,
    address: 'eth',
    uniqueId: 'eth_1',
    mainnet_address: 'eth',
    networks: { 1: { address: 'eth', decimals: 18 }, 8453: { address: zeroAddress, decimals: 18 } },
  };
  mocks.store.setState({ favorites: { eth_1: legacy } });
  const [base] = getFavoriteAssets(mocks.store.getState().favorites ?? {}, 8453);
  expect(base).toMatchObject({ address: zeroAddress, chainId: 8453, uniqueId: `${zeroAddress}_8453`, mainnetAddress: 'eth' });
  await toggleFavorite(base);
  expect(mocks.store.getState().favorites).toEqual({});
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it('refreshes Solana metadata while preserving case and saved membership', async () => {
  mocks.store.setState({ favorites: { [solKey]: { ...sol, name: 'Old name', icon_url: 'https://example.com/old.png' } } });
  const favorites = await getFavorites();
  expect(Object.keys(favorites)).toEqual([solKey]);
  expect(favorites[solKey]).toMatchObject({ ...sol, network: 'solana', favorite: true });
});

it.each([evm, sol])('preserves saved metadata when refresh fails on $chainId', async asset => {
  mocks.store.setState({ favorites: { [asset.uniqueId]: asset } });
  mocks.fetch.mockRejectedValue(new Error('Metadata request failed'));
  expect(await getFavorites()).toEqual({ [asset.uniqueId]: asset });
  expect(mocks.store.getState().favorites).toEqual({ [asset.uniqueId]: asset });
});

it('recomputes native identity for each favorite deployment without changing the stored record', () => {
  const bscEth = '0x2170ed0880ac9a755fd29b2688956bd959f933f8';
  const eth: RainbowToken = {
    ...evm,
    address: ETH_ADDRESS,
    uniqueId: 'eth_1',
    isNativeAsset: true,
    networks: {
      1: { address: ETH_ADDRESS, decimals: 18 },
      56: { address: bscEth, decimals: 18 },
      8453: { address: zeroAddress, decimals: 18 },
    },
  };
  const original = structuredClone(eth);
  const favorites = { [eth.uniqueId]: eth };
  expect(getFavoriteAssets(favorites, 1)).toMatchObject([{ address: ETH_ADDRESS, chainId: 1, isNativeAsset: true }]);
  expect(getFavoriteAssets(favorites, 56)).toMatchObject([{ address: bscEth, chainId: 56, isNativeAsset: false }]);
  expect(getFavoriteAssets(favorites, 8453)).toMatchObject([{ address: zeroAddress, chainId: 8453, isNativeAsset: true }]);
  expect(eth).toEqual(original);

  const tokenizedEth: RainbowToken = { ...eth, address: bscEth, chainId: 56, uniqueId: `${bscEth}_56`, isNativeAsset: false };
  expect(getFavoriteAssets({ [tokenizedEth.uniqueId]: tokenizedEth }, 8453)).toMatchObject([
    { address: zeroAddress, chainId: 8453, isNativeAsset: true },
  ]);
});

it('replaces deployments on successful refresh while retaining a favorite whose fetch fails', async () => {
  const saved: RainbowToken = { ...evm, networks: { ...evm.networks, 8453: { address: '0x1234', decimals: 18 } } };
  mocks.store.setState({ favorites: { [evmKey]: saved, [solKey]: sol } });
  mocks.fetch.mockImplementation(async ({ chainId }) => {
    if (chainId === SOLANA_CHAIN_ID) throw new Error('Metadata request failed');
    return evm;
  });

  const favorites = await getFavorites();
  expect(favorites[evmKey].networks).toEqual(evm.networks);
  expect(favorites[solKey]).toEqual(sol);
  expect(getFavoriteAssets(favorites, 8453)).toEqual([]);
  expect(mocks.store.getState().favorites).toEqual(favorites);
});

it('selects a chain-specific address while preserving cross-chain deployment metadata', () => {
  const mixed: RainbowToken = { ...evm, networks: { ...evm.networks, ...sol.networks } };
  const records = { [evmKey]: mixed };
  const [evmFavorite] = getFavoriteAssets(records, ChainId.mainnet);
  const [solanaFavorite] = getFavoriteAssets(records, SOLANA_CHAIN_ID);
  expectTypeOf(evmFavorite.address).toEqualTypeOf<AddressOrEth>();
  expectTypeOf(solanaFavorite.address).toEqualTypeOf<SolanaAddress>();
  expect(evmFavorite.address).toBe(evm.address);
  expect(solanaFavorite.address).toBe(mint);
  expect(evmFavorite.networks).toBe(mixed.networks);
  expect(solanaFavorite.networks).toBe(mixed.networks);
});

it('names the network of the deployment it returns, not the one the favorite was saved on', () => {
  const baseUsdc = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
  const networks = { ...evm.networks, 8453: { address: baseUsdc, decimals: 6 } } as const;
  const saved: RainbowToken = { ...evm, address: baseUsdc, chainId: 8453, network: 'base', uniqueId: `${baseUsdc}_8453`, networks };
  const favorites = { [saved.uniqueId]: saved };
  expect(getFavoriteAssets(favorites, 1)).toMatchObject([{ address: evm.address, chainId: 1, network: 'mainnet' }]);
  expect(getFavoriteAssets(favorites, 8453)).toMatchObject([{ address: baseUsdc, chainId: 8453, network: 'base' }]);
});

const bridgedNetworks = {
  10: { address: '0x7f5c764cbc14f9669b88837ca1490cca17c31607', decimals: 6 },
  42161: { address: '0xff970a61a04b1ca14834a43f5de4533ebddb5cc8', decimals: 6 },
} as const;
const ethereumAndBase = { ...evm.networks, 8453: { address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', decimals: 6 } } as const;
function deployment(networks: NonNullable<RainbowToken['networks']>, chainId: 1 | 10 | 8453 | 42161): RainbowToken {
  const address = networks[chainId]?.address;
  if (!address) throw new Error('Missing deployment');
  return { ...evm, address, chainId, uniqueId: `${address}_${chainId}`, networks };
}

it.each([
  ['Optimism and Arbitrum', deployment(bridgedNetworks, 10), deployment(bridgedNetworks, 42161)],
  ['Ethereum and Base', deployment(ethereumAndBase, 1), deployment(ethereumAndBase, 8453)],
])('removes every saved record of a token starred separately on %s', async (_networks, first, second) => {
  for (const tapped of [first, second]) {
    mocks.store.setState({ favorites: { [first.uniqueId]: first, [second.uniqueId]: second, [solKey]: sol } });
    expect(await toggleFavorite(tapped)).toBe(false);
    expect(mocks.store.getState().favorites).toEqual({ [solKey]: sol });
  }
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it('saves one favorite when linked deployments are starred before the first save finishes', async () => {
  // Search results can carry only their own deployment; the metadata lists every linked one.
  const [optimism, arbitrum] = ([10, 42161] as const).map(chainId => ({
    ...deployment(bridgedNetworks, chainId),
    networks: { [chainId]: bridgedNetworks[chainId] },
  }));
  mocks.fetch.mockResolvedValue({ ...evm, networks: bridgedNetworks });

  expect(await Promise.all([toggleFavorite(optimism), toggleFavorite(arbitrum)])).toEqual([true, true]);
  const favorites = mocks.store.getState().favorites ?? {};
  expect(Object.keys(favorites)).toHaveLength(1);
  expect(getSavedFavoriteId(optimism, favorites)).toBeDefined();
  expect(getSavedFavoriteId(arbitrum, favorites)).toBeDefined();
});

const ethNetworks = { 1: { address: ETH_ADDRESS, decimals: 18 }, 8453: { address: zeroAddress, decimals: 18 } } as const;
const savedEth: RainbowToken = { ...evm, address: ETH_ADDRESS, uniqueId: `${ETH_ADDRESS}_1`, networks: ethNetworks };

it('keeps every ETH deployment when ETH and WETH are refreshed together', async () => {
  const savedWeth: RainbowToken = {
    ...evm,
    address: WETH_ADDRESS,
    uniqueId: `${WETH_ADDRESS}_1`,
    networks: { 1: { address: WETH_ADDRESS, decimals: 18 } },
  };
  mocks.store.setState({ favorites: { [savedEth.uniqueId]: savedEth, [savedWeth.uniqueId]: savedWeth } });
  mocks.fetch.mockImplementation(async ({ address }: { address: AddressOrEth }) => (address === ETH_ADDRESS ? savedEth : savedWeth));

  const favorites = await getFavorites();
  expect(favorites[savedEth.uniqueId]).toMatchObject({ address: ETH_ADDRESS, name: 'Ethereum', networks: ethNetworks });
  expect(favorites[savedWeth.uniqueId].networks).toEqual(savedWeth.networks);
});

it('adds the starred deployment to a linked record that does not list it', async () => {
  const incomplete: RainbowToken = { ...savedEth, networks: { 1: ethNetworks[1] } };
  mocks.store.setState({ favorites: { [incomplete.uniqueId]: incomplete, [solKey]: sol } });
  mocks.fetch.mockResolvedValue(savedEth);
  const baseEth: RainbowToken = {
    ...evm,
    address: zeroAddress,
    chainId: 8453,
    uniqueId: `${zeroAddress}_8453`,
    networks: { 8453: ethNetworks[8453] },
  };

  expect(await toggleFavorite(baseEth)).toBe(true);
  const favorites = mocks.store.getState().favorites;
  expect(favorites).toEqual({ [incomplete.uniqueId]: { ...incomplete, networks: ethNetworks }, [solKey]: sol });
  expect(getSavedFavoriteId(baseEth, favorites)).toBe(incomplete.uniqueId);
});

it('shows one row for linked deployments that were saved separately', () => {
  const [ethereum, base] = ([1, 8453] as const).map(chainId => deployment(ethereumAndBase, chainId));
  const favorites = { [ethereum.uniqueId]: ethereum, [base.uniqueId]: base };
  expect(getFavoriteAssets(favorites, 1).map(({ uniqueId }) => uniqueId)).toEqual([ethereum.uniqueId]);
  expect(getFavoriteAssets(favorites, 8453).map(({ uniqueId }) => uniqueId)).toEqual([base.uniqueId]);
});
