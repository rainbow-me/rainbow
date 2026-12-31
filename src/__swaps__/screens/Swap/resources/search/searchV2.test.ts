import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChainId } from '@/features/network/types/backendNetworks';
import { type TokenSearchResult } from '@/features/token-search/core/tokenSearch';
import { fetchTokenSearch } from '@/features/token-search/data/tokenSearch';
import { getProvider } from '@/handlers/web3';
import { logger } from '@/logger';

import { discoverSearchQueryFunction } from './searchV2';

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
const contractCalls = vi.hoisted(() => vi.fn());
vi.mock('@ethersproject/contracts', () => ({
  Contract: class {
    constructor(address: string) {
      contractCalls(address);
    }
    name = async () => 'USD Coin';
    symbol = async () => 'USDC';
    decimals = async () => 6;
  },
}));

const searchTokens = vi.mocked(fetchTokenSearch);

const CHAIN_IDS = `${ChainId.mainnet},${ChainId.base}`;

function token(symbol: string, verification: 'VERIFICATION_STATUS_VERIFIED' | 'VERIFICATION_STATUS_UNVERIFIED', address: string) {
  return {
    id: symbol,
    token: { symbol, name: symbol, verification, instances: [{ assetId: `eip155:8453/erc20:${address}`, decimals: 18 }] },
  };
}

const MAINNET_AAA = '0x' + 'a'.repeat(40);

// An unverified result ranked between two verified ones, so splitting must keep each group's order. AAA is deployed on
// Base and mainnet, listed Base first.
const RESULT: TokenSearchResult = {
  sections: [
    {
      type: 'SECTION_TYPE_TOP',
      items: [
        {
          id: 'AAA',
          token: {
            symbol: 'AAA',
            name: 'AAA',
            verification: 'VERIFICATION_STATUS_VERIFIED',
            instances: [
              { assetId: `eip155:8453/erc20:${'0x' + '1'.repeat(40)}`, decimals: 18 },
              { assetId: `eip155:1/erc20:${MAINNET_AAA}`, decimals: 18 },
            ],
          },
        },
      ],
    },
    {
      type: 'SECTION_TYPE_TOKENS',
      items: [
        token('BBB', 'VERIFICATION_STATUS_UNVERIFIED', '0x' + '2'.repeat(40)),
        token('CCC', 'VERIFICATION_STATUS_VERIFIED', '0x' + '3'.repeat(40)),
        token('DDD', 'VERIFICATION_STATUS_UNVERIFIED', '0x' + '4'.repeat(40)),
      ],
    },
  ],
};

describe('discoverSearchQueryFunction', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    searchTokens.mockReset();
    vi.mocked(getProvider).mockClear();
  });

  it('searches the backend token search with the flag on and splits results by verification', async () => {
    searchTokens.mockResolvedValue(RESULT);

    const results = await discoverSearchQueryFunction({ query: 'usdc', chainIds: CHAIN_IDS, tokenSearchV2: true }, null);

    expect(searchTokens).toHaveBeenCalledWith(
      { query: 'usdc', category: 'CATEGORY_TOKENS', chainIds: [ChainId.mainnet, ChainId.base], limit: 50 },
      null
    );
    expect(results.verifiedAssets.map(asset => [asset.symbol, asset.chainId, asset.address])).toEqual([
      ['AAA', ChainId.base, '0x' + '1'.repeat(40)],
      ['AAA', ChainId.mainnet, MAINNET_AAA],
      ['CCC', ChainId.base, '0x' + '3'.repeat(40)],
    ]);
    expect(results.highLiquidityAssets.map(asset => asset.symbol)).toEqual(['BBB', 'DDD']);
    expect(results.lowLiquidityAssets).toEqual([]);
  });

  it('fetches mainnet defaults with an empty query when no chain is selected', async () => {
    searchTokens.mockResolvedValue({});
    await expect(discoverSearchQueryFunction({ query: '', chainIds: CHAIN_IDS, tokenSearchV2: true }, null)).resolves.toEqual({
      verifiedAssets: [],
      highLiquidityAssets: [],
      lowLiquidityAssets: [],
    });
    expect(searchTokens).toHaveBeenCalledExactlyOnceWith(
      { query: '', category: 'CATEGORY_TOKENS', chainIds: [ChainId.mainnet], limit: 50 },
      null
    );
  });

  it('shows no results for a pasted address the backend finds nothing for, without the legacy search or an on-chain read', async () => {
    // The gateway omits empty repeated fields, so no match has no sections at all
    searchTokens.mockResolvedValue({});
    const legacyFetch = vi.fn();
    vi.stubGlobal('fetch', legacyFetch);
    const logError = vi.spyOn(logger, 'error');

    const results = await discoverSearchQueryFunction(
      { query: '0x0000000000000000000000000000000000000bad', chainIds: CHAIN_IDS, tokenSearchV2: true },
      null
    );

    expect(results).toEqual({ verifiedAssets: [], highLiquidityAssets: [], lowLiquidityAssets: [] });
    expect(legacyFetch).not.toHaveBeenCalled();
    expect(getProvider).not.toHaveBeenCalled();
    expect(logError).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'a failed request, and logs it', error: new Error('boom'), logged: 1 },
    {
      name: 'a request superseded by the next keystroke, without logging',
      error: Object.assign(new Error('aborted'), { name: 'AbortError' }),
      logged: 0,
    },
  ])('preserves the error for $name', async ({ error, logged }) => {
    searchTokens.mockRejectedValue(error);
    const logError = vi.spyOn(logger, 'error').mockImplementation(() => undefined);

    await expect(discoverSearchQueryFunction({ query: 'usdc', chainIds: CHAIN_IDS, tokenSearchV2: true }, null)).rejects.toBe(error);
    // The cause lets Sentry drop network failures and 5xx responses
    expect(logError.mock.calls.map(([entry]) => (entry as Error).cause)).toEqual(logged ? [error] : []);
  });

  it.each([
    { name: 'the default list with the flag off', query: '', tokenSearchV2: false },
    { name: 'a query with the flag off', query: 'usdc', tokenSearchV2: false },
  ])('keeps the legacy search for $name', async ({ query, tokenSearchV2 }) => {
    const legacyFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [] }), { status: 200 }));
    vi.stubGlobal('fetch', legacyFetch);

    await discoverSearchQueryFunction({ query, chainIds: CHAIN_IDS, tokenSearchV2 }, null);

    expect(searchTokens).not.toHaveBeenCalled();
    expect(legacyFetch).toHaveBeenCalled();
  });
});

it.each(['0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 'a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'])(
  'normalizes the legacy RPC fallback address and ID for %s',
  async query => {
    contractCalls.mockClear();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [] }), { status: 200 })));
    try {
      const results = await discoverSearchQueryFunction({ query, chainIds: CHAIN_IDS, tokenSearchV2: false }, null);
      expect(contractCalls).toHaveBeenCalledExactlyOnceWith('0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48');
      expect(results.lowLiquidityAssets).toMatchObject([
        {
          address: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
          uniqueId: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48_1',
          mainnetAddress: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
          chainId: ChainId.mainnet,
          symbol: 'USDC',
          decimals: 6,
          isVerified: false,
        },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  }
);

vi.mock('@/features/solana/data/solanaBalancesStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useSolanaBalancesAddress: createBaseStore(() => null) };
});
