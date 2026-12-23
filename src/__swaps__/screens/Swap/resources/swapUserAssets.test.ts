import { address } from '@solana/addresses';
import { beforeEach, expect, it, vi } from 'vitest';

import { type SolanaBalance } from '@/features/solana/core/balances';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { userAssetsSearchActions } from '@/state/assets/userAssetsSearch';

import { combineSwapHoldings, getSwapChainList, useSwapHoldings, useSwapHoldingSearchResults, type SwapHolding } from './swapUserAssets';

const stores = await vi.hoisted(async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return {
    evm: createBaseStore(() => ({
      userAssets: new Map<string, SwapHolding>(),
      hiddenAssets: new Set<string>(),
      chainBalances: new Map([
        [1, 30],
        [8453, 10],
      ]),
    })),
    sol: createBaseStore<{ data: { balances: Map<string, SolanaBalance> } | undefined }>(() => ({ data: undefined })),
    enabled: createBaseStore<boolean>(() => true),
    chains: [1, 8453],
  };
});
vi.mock('@/state/assets/userAssets', () => ({
  useUserAssetsStore: stores.evm,
  userAssetsActions: { getBalanceSortedChainList: () => stores.chains, getChainsWithBalance: () => stores.chains },
}));
vi.mock('@/state/assets/userAssetsStoreManager', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { userAssetsStoreManager: createBaseStore(() => ({ currency: 'USD' })) };
});
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({
  useSolanaBalancesAddress: stores.enabled,
  useSolanaWalletBalances: stores.sol,
}));
const mint = address('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN');
const sol: SolanaBalance = {
  address: mint,
  chainId: SOLANA_CHAIN_ID,
  isNativeAsset: false,
  uniqueId: `${mint}_${SOLANA_CHAIN_ID}`,
  assetId: `solana:mainnet/token:${mint}`,
  name: 'Jupiter',
  symbol: 'JUP',
  decimals: 6,
  balance: { amount: '2', display: '2 JUP' },
  native: { balance: { amount: '20', display: '$20.00' } },
  colors: { primary: '#abcdef' },
};
function evm(chainId: 1 | 8453, value: string): SwapHolding {
  return {
    address: 'eth',
    uniqueId: `eth_${chainId}`,
    chainId,
    decimals: 18,
    name: 'Ethereum',
    symbol: 'ETH',
    isNativeAsset: true,
    isVerified: true,
    highLiquidity: true,
    isRainbowCurated: true,
    networks: {},
    balance: { amount: '1', display: '1 ETH' },
    native: { balance: { amount: value, display: `$${value}` } },
  };
}
beforeEach(() => {
  stores.enabled.setState(true, true);
  stores.evm.setState({
    userAssets: new Map([
      ['eth_1', evm(1, '30')],
      ['eth_8453', evm(8453, '10')],
    ]),
    hiddenAssets: new Set(),
  });
  stores.sol.setState({ data: { balances: new Map([[sol.uniqueId, sol]]) } });
  userAssetsSearchActions.reset();
});
it('interleaves owned Solana by value without requiring favorites, retaining colors and balance displays', () => {
  expect([...useSwapHoldings.getState().keys()]).toEqual(['eth_1', sol.uniqueId, 'eth_8453']);
  expect(useSwapHoldings.getState().get(sol.uniqueId)).toMatchObject({ colors: sol.colors, balance: sol.balance, native: sol.native });
  expect(combineSwapHoldings(stores.evm.getState().userAssets, undefined)).toBe(stores.evm.getState().userAssets);
});
it('updates shared results for filters, hidden holdings, refreshed balances and feature/account availability', async () => {
  const changes = vi.fn();
  const stop = useSwapHoldingSearchResults.subscribe(changes);
  try {
    expect(useSwapHoldingSearchResults.getState()).toEqual(['eth_1', sol.uniqueId, 'eth_8453']);
    userAssetsSearchActions.setChainFilter(SOLANA_CHAIN_ID);
    expect(useSwapHoldingSearchResults.getState()).toEqual([sol.uniqueId]);
    stores.evm.setState({ hiddenAssets: new Set([sol.uniqueId]) });
    expect(useSwapHoldingSearchResults.getState()).toEqual([]);
    stores.evm.setState({ hiddenAssets: new Set() });
    stores.sol.setState({ data: { balances: new Map() } });
    expect(useSwapHoldingSearchResults.getState()).toEqual([]);
    stores.sol.setState({ data: { balances: new Map([[sol.uniqueId, sol]]) } });
    expect(useSwapHoldingSearchResults.getState()).toEqual([sol.uniqueId]);
    stores.enabled.setState(false, true);
    expect(useSwapHoldingSearchResults.getState()).toEqual([]);
    userAssetsSearchActions.setChainFilter(undefined);
    expect(useSwapHoldingSearchResults.getState()).toEqual(['eth_1', 'eth_8453']);
    await vi.waitFor(() => expect(changes).toHaveBeenCalled());
  } finally {
    stop();
  }
});
it('applies the same small-balance threshold and preserves exact mint casing', () => {
  stores.sol.setState({
    data: { balances: new Map([[sol.uniqueId, { ...sol, native: { balance: { amount: '0.001', display: '$0.00' } } }]]) },
  });
  expect(useSwapHoldingSearchResults.getState()).not.toContain(sol.uniqueId);
  userAssetsSearchActions.setSearchQuery(`  ${mint}  `);
  expect(userAssetsSearchActions.getSearchQuery()).toBe(mint);
  expect(useSwapHoldingSearchResults.getState()).toEqual([sol.uniqueId]);
  userAssetsSearchActions.setSearchQuery(mint.toLowerCase());
  expect(useSwapHoldingSearchResults.getState()).toEqual([]);
  userAssetsSearchActions.setSearchQuery('jup');
  expect(useSwapHoldingSearchResults.getState()).toEqual([sol.uniqueId]);
});

vi.mock('@/features/solana/data/solanaWalletBalanceStore', () => ({ useSolanaWalletBalance: { getState: () => '20' } }));

it('inserts Solana in the shared network order without mutating memoized EVM lists', () => {
  expect(getSwapChainList(true)).toEqual([1, SOLANA_CHAIN_ID, 8453]);
  expect(getSwapChainList(true)).toEqual([1, SOLANA_CHAIN_ID, 8453]);
  expect(stores.chains).toEqual([1, 8453]);
  stores.enabled.setState(false, true);
  expect(getSwapChainList(true)).toBe(stores.chains);
});

it('keeps Solana row references when only an EVM balance changes', async () => {
  const changed = vi.fn();
  const stop = useSwapHoldings.subscribe(changed);
  try {
    const before = useSwapHoldings.getState().get(sol.uniqueId);
    stores.evm.setState({ userAssets: new Map([['eth_1', evm(1, '19')]]) });
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    expect([...useSwapHoldings.getState().keys()]).toEqual([sol.uniqueId, 'eth_1']);
    expect(useSwapHoldings.getState().get(sol.uniqueId)).toBe(before);
  } finally {
    stop();
  }
});
