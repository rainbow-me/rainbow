import { describe, expect, it, vi } from 'vitest';

import { ChainId } from '@/features/network/types/backendNetworks';
import { SOLANA_CHAIN_ID, SOLANA_MAINNET_CHAIN } from '@/features/solana/core/chainId';

import { fetchTokenSearch } from './tokenSearch';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({ get }) }));
vi.mock('@/features/config/stores/remoteConfig', () => import('@/features/config/stores/__mocks__/remoteConfig'));

describe('fetchTokenSearch', () => {
  it('sends chains as CAIP-2 ids and returns the search result', async () => {
    const result = { sections: [] };
    get.mockResolvedValue({ data: { result } });

    await expect(
      fetchTokenSearch(
        {
          query: 'usdc',
          category: 'CATEGORY_TOKENS',
          chainIds: [ChainId.mainnet, ChainId.base],
          preferredChainId: ChainId.base,
          limit: 20,
        },
        null
      )
    ).resolves.toBe(result);

    expect(get).toHaveBeenCalledWith('/search/Search', {
      abortController: null,
      params: {
        query: 'usdc',
        category: 'CATEGORY_TOKENS',
        chainIds: 'eip155:1,eip155:8453',
        preferredChainId: 'eip155:8453',
        limit: '20',
      },
    });
  });
});

it('supports mixed EVM and Solana filters without changing mint case', async () => {
  get.mockResolvedValue({ data: { result: {} } });
  const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
  await fetchTokenSearch({ query: mint, chainIds: [ChainId.base, SOLANA_CHAIN_ID], preferredChainId: SOLANA_CHAIN_ID }, null);
  expect(get).toHaveBeenLastCalledWith('/search/Search', {
    abortController: null,
    params: { query: mint, chainIds: `eip155:8453,${SOLANA_MAINNET_CHAIN}`, preferredChainId: SOLANA_MAINNET_CHAIN },
  });
});

it.each([
  [ChainId.mainnet, 'eip155:1'],
  [SOLANA_CHAIN_ID, SOLANA_MAINNET_CHAIN],
] as const)('sends an empty query with the strict default-list chain %s', async (chainId, caip2) => {
  get.mockResolvedValue({ data: { result: {} } });
  await expect(fetchTokenSearch({ query: '', category: 'CATEGORY_TOKENS', chainIds: [chainId], limit: 50 }, null)).resolves.toEqual({});
  expect(get).toHaveBeenLastCalledWith('/search/Search', {
    abortController: null,
    params: { query: '', category: 'CATEGORY_TOKENS', chainIds: caip2, limit: '50' },
  });
});
