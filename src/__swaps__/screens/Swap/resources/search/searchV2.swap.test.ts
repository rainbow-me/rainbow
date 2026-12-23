import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { TOKEN_SEARCH_V2 } from '@/features/config/constants/experimental';
import { useExperimentalConfigStore } from '@/features/config/stores/experimentalConfigStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type TokenSearchItem } from '@/features/token-search/core/tokenSearch';
import { fetchTokenSearch } from '@/features/token-search/data/tokenSearch';

import { useSwapsSearchStore, useSwapTokenSearchStore, useTokenSearchStore, useUnverifiedTokenSearchStore } from './searchV2';

vi.mock('@/features/token-search/data/tokenSearch', async importOriginal => ({
  ...(await importOriginal<typeof import('@/features/token-search/data/tokenSearch')>()),
  fetchTokenSearch: vi.fn(),
}));
vi.mock('@/features/config/stores/remoteConfig', () => import('@/features/config/stores/__mocks__/remoteConfig'));
vi.mock('@/state/swaps/swapsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useSwapsStore: createBaseStore(() => ({ selectedOutputChainId: 1 })) };
});
vi.mock('@/handlers/web3', () => ({ getProvider: vi.fn() }));

const searchTokens = vi.mocked(fetchTokenSearch);

const ZERO = '0x0000000000000000000000000000000000000000';
const USDC_MAINNET = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const USDC_BASE = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const BRETT_BASE = '0x532f27101965dd16442e59d40670faf5ebb142e4';

function item(symbol: string, instances: [assetId: string, decimals: number][], verified = true): TokenSearchItem {
  return {
    id: symbol,
    token: {
      symbol,
      name: symbol,
      iconUrl: 'https://example.com/icon.png',
      verification: verified ? 'VERIFICATION_STATUS_VERIFIED' : 'VERIFICATION_STATUS_UNVERIFIED',
      instances: instances.map(([assetId, decimals]) => ({ assetId, decimals })),
    },
  };
}

const USDC = item('USDC', [
  [`eip155:1/erc20:${USDC_MAINNET}`, 6],
  [`eip155:8453/erc20:${USDC_BASE}`, 6],
]);
const ETH = item('ETH', [
  ['eip155:1/native:eth', 18],
  [`eip155:8453/native:${ZERO}`, 18],
]);
const BRETT = item('BRETT', [[`eip155:8453/erc20:${BRETT_BASE}`, 18]]);

function search(query: string, chainId: ChainId) {
  return useSwapTokenSearchStore.getState().fetch({ query, chainId }, { force: true, updateQueryKey: true });
}

describe('useSwapTokenSearchStore', () => {
  beforeAll(() => {
    useExperimentalConfigStore.getState().setFlag(TOKEN_SEARCH_V2, true);
  });

  afterEach(() => {
    searchTokens.mockReset();
  });

  it.each([
    {
      name: 'USDC on Base, listed mainnet first',
      result: USDC,
      query: 'usdc',
      chainId: ChainId.base,
      expected: { address: USDC_BASE, chainId: ChainId.base, decimals: 6, isNativeAsset: false, uniqueId: `${USDC_BASE}_${ChainId.base}` },
    },
    {
      name: 'ETH on Base',
      result: ETH,
      query: 'eth',
      chainId: ChainId.base,
      expected: { address: ZERO, chainId: ChainId.base, decimals: 18, isNativeAsset: true, uniqueId: `${ZERO}_${ChainId.base}` },
    },
    {
      name: 'ETH on mainnet',
      result: ETH,
      query: 'eth',
      chainId: ChainId.mainnet,
      expected: { address: 'eth', chainId: ChainId.mainnet, decimals: 18, isNativeAsset: true, uniqueId: `eth_${ChainId.mainnet}` },
    },
  ])('opens $name on the output chain', async ({ result, query, chainId, expected }) => {
    searchTokens.mockResolvedValue({ sections: [{ type: 'SECTION_TYPE_TOP', items: [result] }] });

    const results = await search(query, chainId);

    expect(searchTokens).toHaveBeenCalledTimes(1);
    expect(searchTokens.mock.calls[0][0]).toEqual({ query, category: 'CATEGORY_TOKENS', chainIds: [chainId], limit: 50 });
    expect(results?.verified).toHaveLength(1);
    expect(results?.verified[0]).toMatchObject(expected);
    expect(results?.verified[0].networks[chainId]).toEqual({ address: expected.address, decimals: expected.decimals });
  });

  it('looks on every chain when nothing verified is on the output chain, and opens the match where it is deployed', async () => {
    searchTokens.mockResolvedValueOnce({}).mockResolvedValueOnce({ sections: [{ type: 'SECTION_TYPE_TOP', items: [BRETT] }] });

    const results = await search('brett', ChainId.optimism);

    expect(searchTokens.mock.calls[1][0]).toEqual({ query: 'brett', category: 'CATEGORY_TOKENS', limit: 50 });
    expect(results?.verified).toEqual([]);
    expect(results?.crosschain[0]).toMatchObject({ address: BRETT_BASE, chainId: ChainId.base, decimals: 18 });
  });

  it('finds a pasted address deployed only on another chain', async () => {
    searchTokens.mockResolvedValueOnce({}).mockResolvedValueOnce({ sections: [{ type: 'SECTION_TYPE_TOP', items: [BRETT] }] });

    const results = await search(BRETT_BASE, ChainId.mainnet);

    expect(results?.crosschain.map(asset => asset.address)).toEqual([BRETT_BASE]);
  });

  it.each([ChainId.base, 1399811149])('fetches defaults only on chain %s, including empty answers', async chainId => {
    searchTokens.mockResolvedValue({});
    const results = await useSwapTokenSearchStore.getState().fetch({ query: '', chainId, includeSolana: true }, { force: true });
    expect(searchTokens).toHaveBeenCalledExactlyOnceWith({ query: '', category: 'CATEGORY_TOKENS', chainIds: [chainId], limit: 50 }, null);
    expect(results).toEqual({ verified: [], unverified: [], crosschain: [] });
  });

  it('lets a failed request reach the store', async () => {
    searchTokens.mockRejectedValue(new Error('boom'));

    await search('usdc', ChainId.base);

    expect(useSwapTokenSearchStore.getState().status).toBe('error');
  });

  it.each([
    { name: 'the flag off', flag: false, searchQuery: 'usdc', legacy: true },
    { name: 'the flag on and no query', flag: true, searchQuery: ' ', legacy: false },
    { name: 'the flag on and a query', flag: true, searchQuery: 'usdc', legacy: false },
  ])('with $name, fetches through the legacy stores: $legacy', async ({ flag, searchQuery, legacy }) => {
    useExperimentalConfigStore.getState().setFlag(TOKEN_SEARCH_V2, flag);
    useSwapsSearchStore.setState({ searchQuery });

    await vi.waitFor(() => expect(useTokenSearchStore.getState().enabled).toBe(legacy));
    expect(useUnverifiedTokenSearchStore.getState().enabled).toBe(legacy);
    expect(useSwapTokenSearchStore.getState().enabled).toBe(flag);

    useExperimentalConfigStore.getState().setFlag(TOKEN_SEARCH_V2, true);
    useSwapsSearchStore.setState({ searchQuery: '' });
  });
});

vi.mock('@/features/solana/data/solanaBalancesStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useSolanaBalancesAddress: createBaseStore(() => null) };
});

it.each(['', 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'])(
  'keeps Solana default/typed ranking, mint casing and colors for %s',
  async query => {
    const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
    const token = item('JUP', [[`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp/token:${mint}`, 6]]);
    if (token.token) token.token.colors = { primary: '#abcdef' };
    searchTokens.mockResolvedValue({ sections: [{ type: 'SECTION_TYPE_TOKENS', items: [token] }] });
    const result = await useSwapTokenSearchStore.getState().fetch({ query, chainId: 1399811149, includeSolana: true }, { force: true });
    expect(result?.verified).toMatchObject([{ address: mint, chainId: 1399811149, colors: { primary: '#abcdef' } }]);
    expect(searchTokens.mock.calls.at(-1)?.[0]).toMatchObject({ query, chainIds: [1399811149] });
  }
);

it('keeps mixed-chain backend ranking and isolates cache entries when Solana is disabled', async () => {
  const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
  const sol = item('MATCH', [[`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp/token:${mint}`, 6]]);
  const evm = item('MATCH', [[`eip155:8453/erc20:${BRETT_BASE}`, 18]]);
  searchTokens.mockImplementation(async ({ chainIds }) =>
    chainIds ? {} : { sections: [{ type: 'SECTION_TYPE_TOKENS', items: [sol, evm] }] }
  );
  const enabled = await useSwapTokenSearchStore
    .getState()
    .fetch({ query: 'MATCH', chainId: ChainId.mainnet, includeSolana: true }, { force: true });
  const disabled = await useSwapTokenSearchStore
    .getState()
    .fetch({ query: 'MATCH', chainId: ChainId.mainnet, includeSolana: false }, { force: true });
  expect(enabled?.crosschain.map(asset => asset.chainId)).toEqual([1399811149, ChainId.base]);
  expect(disabled?.crosschain.map(asset => asset.chainId)).toEqual([ChainId.base]);
  expect(useSwapTokenSearchStore.getState().getCacheEntry({ query: 'MATCH', chainId: ChainId.mainnet, includeSolana: true })?.data).toEqual(
    enabled
  );
});
