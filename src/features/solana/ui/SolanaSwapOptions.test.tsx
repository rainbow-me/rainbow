import { beforeEach, expect, it, vi } from 'vitest';

import { type SearchAsset } from '@/__swaps__/types/search';
import { type RainbowToken } from '@/entities/tokens';
import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import { SOLANA_CHAIN_ID, SOLANA_MAINNET_CHAIN } from '@/features/solana/core/chainId';
import { parseSolanaSearchResults } from '@/features/solana/core/tokenSearch';

import { SolanaSwapOptions } from './SolanaSwapOptions';
import { useSolanaSwapOptions } from './useSolanaSwapOptions';

const mocks = vi.hoisted(() => ({
  address: 'enabled' as string | null,
  favorites: [] as RainbowToken[],
  evmFavorites: {} as Record<string, RainbowToken>,
  outputQuery: '',
  inputQuery: '',
  results: {} as Record<string, unknown>,
  balances: new Map(),
  evmAssets: new Map<string, SearchAsset>(),
  select: vi.fn(),
  output: null as SearchAsset | null,
  input: { chainId: 8453, isNativeAsset: true, uniqueId: 'eth_8453', name: 'Ethereum', symbol: 'ETH', decimals: 18, address: 'eth' },
}));
vi.mock('@/resources/favorites', async original => ({
  ...(await original<typeof import('@/resources/favorites')>()),
  useFavorites: () => ({
    favoritesMetadata: { ...mocks.evmFavorites, ...Object.fromEntries(mocks.favorites.map(token => [token.uniqueId, token])) },
  }),
}));
vi.mock('@/design-system', () => ({ Box: 'Box' }));
vi.mock('@/__swaps__/screens/Swap/providers/swap-provider', () => ({
  useSwapContext: () => ({
    internalSelectedInputAsset: { value: mocks.input },
    internalSelectedOutputAsset: { value: mocks.output },
    SwapInputController: { inputValues: { value: { inputAmount: '0.001' } } },
  }),
}));
vi.mock('@/__swaps__/screens/Swap/resources/search/searchV2', () => ({
  useSwapsSearchStore: (select: (state: unknown) => unknown) => select({ searchQuery: mocks.outputQuery }),
}));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({
  useSolanaBalancesAddress: () => mocks.address,
  useSolanaWalletBalances: (select: (state: unknown) => unknown) => select({ data: { balances: mocks.balances } }),
}));
vi.mock('@/features/solana/data/solanaTokenSearchStore', () => {
  const store = (select: (state: unknown) => unknown) =>
    select({ getCacheEntry: ({ query }: { query: string }) => ({ data: mocks.results[query] }) });
  return { useSolanaInputSearchQuery: () => mocks.inputQuery, useSolanaInputTokenSearch: store, useSolanaOutputTokenSearch: store };
});
vi.mock('@/features/solana/data/swapSelection', () => ({ selectSolanaSwap: mocks.select }));
vi.mock('@/__swaps__/screens/Swap/components/CoinRow', () => ({ CoinRow: 'TokenRow' }));

const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const [jup] = parseSolanaSearchResults({
  sections: [
    {
      type: 'SECTION_TYPE_TOP',
      items: [
        {
          id: mint,
          token: { symbol: 'JUP', name: 'Jupiter', instances: [{ assetId: `${SOLANA_MAINNET_CHAIN}/token:${mint}`, decimals: 6 }] },
        },
      ],
    },
  ],
});
beforeEach(() => {
  mocks.address = 'enabled';
  mocks.favorites = [];
  mocks.evmFavorites = {};
  mocks.input = { chainId: 8453, isNativeAsset: true, uniqueId: 'eth_8453', name: 'Ethereum', symbol: 'ETH', decimals: 18, address: 'eth' };
  mocks.output = null;
  mocks.outputQuery = '';
  mocks.inputQuery = '';
  mocks.results = {};
  mocks.balances.clear();
  mocks.evmAssets.clear();
  mocks.select.mockClear();
});

it('shows no hardcoded Solana defaults while the query is empty', () => {
  expect(SolanaSwapOptions({ output: true })).toBeNull();
  expect(SolanaSwapOptions({ output: false })).toBeNull();
  mocks.outputQuery = 'JUP';
  expect(SolanaSwapOptions({ output: true })).toBeNull();
});
it('selects a backend result with its exact mint and decimals, preserving the Base ETH input amount', () => {
  mocks.outputQuery = 'JUP';
  mocks.results.JUP = [jup];
  const tree = SolanaSwapOptions({ output: true });
  if (!tree) throw new Error('Expected output search results');
  const [row] = tree.props.children;
  row.props.onPress();
  expect(mocks.select).toHaveBeenCalledWith({
    inputAsset: expect.objectContaining({ chain: 'evm', asset: TEST_SWAP_ASSETS['base-eth'].asset }),
    outputAsset: jup,
    amount: '0.001',
  });
});
it('only offers owned, parsed balances for input searches and masks the entire list when disabled', () => {
  mocks.inputQuery = mint;
  mocks.results[mint] = [jup];
  expect(SolanaSwapOptions({ output: false })).toBeNull();
  mocks.balances.set(`${mint}_${SOLANA_CHAIN_ID}`, {});
  const tree = SolanaSwapOptions({ output: false });
  if (!tree) throw new Error('Expected owned input search results');
  const [row] = tree.props.children;
  row.props.onPress();
  expect(mocks.select).toHaveBeenCalledWith({ inputAsset: jup, outputAsset: null, amount: '0' });
  mocks.address = null;
  expect(SolanaSwapOptions({ output: false })).toBeNull();
});

vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      getChainsLabel: () => ({ 1: 'Ethereum', 8453: 'Base' }),
      getSupportedChainIds: () => [1, 8453],
      getChainsNativeAsset: () => ({ 1: { address: 'eth' }, 8453: { address: 'eth' } }),
    }),
  },
}));
vi.mock('@/state/assets/userAssets', () => {
  const state = () => ({ userAssets: mocks.evmAssets, getUserAsset: (id: string) => mocks.evmAssets.get(id) });
  return {
    useUserAssetsStore: Object.assign((select: (value: ReturnType<typeof state>) => unknown) => select(state()), { getState: state }),
  };
});
it('preserves an existing non-Base ERC-20 selection and its amount when selecting a Solana output', () => {
  mocks.input = {
    chainId: 1,
    isNativeAsset: false,
    uniqueId: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48_1',
    name: 'USD Coin',
    symbol: 'USDC',
    decimals: 6,
    address: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
  };
  mocks.outputQuery = 'JUP';
  mocks.results.JUP = [jup];
  const tree = SolanaSwapOptions({ output: true });
  tree?.props.children[0].props.onPress();
  expect(mocks.select).toHaveBeenCalledWith(
    expect.objectContaining({
      amount: '0.001',
      inputAsset: expect.objectContaining({
        decimals: 6,
        asset: { location: 'evm', kind: 'erc20', chainId: 1, address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' },
      }),
    })
  );
});

it('includes owned EVM tokens in the enabled picker and filters unowned inputs without restricting outputs', () => {
  const owned: SearchAsset = {
    address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
    chainId: 8453,
    name: 'USD Coin',
    symbol: 'USDC',
    decimals: 6,
    uniqueId: TEST_SWAP_ASSETS['base-usdc'].id,
    highLiquidity: true,
    isRainbowCurated: true,
    isVerified: true,
    mainnetAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    networks: {},
  };
  mocks.evmAssets.set(owned.uniqueId, owned);
  expect(useSolanaSwapOptions(false, true).options).toEqual([expect.objectContaining({ id: owned.uniqueId })]);
  expect(useSolanaSwapOptions(true).options.every(asset => asset.chain === 'solana')).toBe(true);
  mocks.inputQuery = 'USDC';
  mocks.outputQuery = 'USDC';
  mocks.results.USDC = [TEST_SWAP_ASSETS['base-usdc']];
  expect(useSolanaSwapOptions(false, true).options).toHaveLength(1);
  mocks.evmAssets.clear();
  expect(useSolanaSwapOptions(false, true).options).toEqual([]);
  expect(useSolanaSwapOptions(true, true).options).toEqual([TEST_SWAP_ASSETS['base-usdc']]);
});

it('preserves the selected EVM output when entering through a Solana input', () => {
  const output: SearchAsset = {
    address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
    chainId: 8453,
    name: 'USD Coin',
    symbol: 'USDC',
    decimals: 6,
    uniqueId: TEST_SWAP_ASSETS['base-usdc'].id,
    highLiquidity: true,
    isRainbowCurated: true,
    isVerified: true,
    mainnetAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    networks: {},
  };
  mocks.output = output;
  mocks.inputQuery = mint;
  mocks.results[mint] = [jup];
  mocks.balances.set(`${mint}_${SOLANA_CHAIN_ID}`, {});
  SolanaSwapOptions({ output: false })?.props.children[0].props.onPress();
  expect(mocks.select).toHaveBeenCalledWith({
    inputAsset: jup,
    outputAsset: expect.objectContaining({ asset: TEST_SWAP_ASSETS['base-usdc'].asset }),
    amount: '0',
  });
});

it('restores saved Solana favorites as selectable empty-query outputs and filters inputs by holdings', () => {
  mocks.favorites = [
    {
      address: TEST_SWAP_ASSETS.bonk.asset.address,
      chainId: SOLANA_CHAIN_ID,
      network: 'solana',
      networks: { [SOLANA_CHAIN_ID]: { address: TEST_SWAP_ASSETS.bonk.asset.address, decimals: 5 } },
      name: 'Bonk',
      symbol: 'BONK',
      decimals: 5,
      isNativeAsset: false,
      favorite: true,
      uniqueId: `${TEST_SWAP_ASSETS.bonk.asset.address}_${SOLANA_CHAIN_ID}`,
    },
  ];
  const options = useSolanaSwapOptions(true).options;
  expect(options).toEqual([expect.objectContaining({ id: TEST_SWAP_ASSETS.bonk.asset.address, asset: TEST_SWAP_ASSETS.bonk.asset })]);
  expect(useSolanaSwapOptions(false).options).toEqual([]);
  mocks.balances.set(mocks.favorites[0].uniqueId, {});
  expect(useSolanaSwapOptions(false).options).toEqual(options);
  mocks.address = null;
  expect(useSolanaSwapOptions(true).options).toEqual([]);
});

it('shows saved EVM output favorites once when also owned and keeps their mainnet favorite identity', () => {
  const token = TEST_SWAP_ASSETS['base-usdc'];
  const mainnetAddress = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
  mocks.evmFavorites = {
    [token.id]: {
      address: token.asset.address,
      chainId: 8453,
      uniqueId: token.id,
      name: token.name,
      symbol: token.symbol,
      decimals: token.decimals,
      network: 'base',
      networks: { 8453: { address: token.asset.address, decimals: token.decimals } },
      mainnet_address: mainnetAddress,
    },
  };
  expect(useSolanaSwapOptions(true, true).options).toMatchObject([{ id: token.id, mainnetAddress }]);
  expect(useSolanaSwapOptions(true).options).toEqual([]);
  mocks.evmAssets.set(token.id, {
    address: token.asset.address,
    chainId: 8453,
    uniqueId: token.id,
    name: token.name,
    symbol: token.symbol,
    decimals: token.decimals,
    mainnetAddress,
    highLiquidity: true,
    isRainbowCurated: true,
    isVerified: true,
    networks: {},
  });
  expect(useSolanaSwapOptions(true, true).options).toHaveLength(1);
});

it('expands canonical ETH favorites into supported deployments without showing disabled EVM chains', () => {
  mocks.evmFavorites = {
    eth_1: {
      address: 'eth',
      chainId: 1,
      uniqueId: 'eth_1',
      name: 'Ethereum',
      symbol: 'ETH',
      decimals: 18,
      network: 'mainnet',
      mainnet_address: 'eth',
      isNativeAsset: true,
      networks: { 1: { address: 'eth', decimals: 18 }, 8453: { address: 'eth', decimals: 18 }, 10: { address: 'eth', decimals: 18 } },
    },
  };
  expect(useSolanaSwapOptions(true, true).options.map(token => token.id)).toEqual(['eth_1', 'eth_8453']);
});
