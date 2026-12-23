import React, { act } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useSwapsSearchStore, useSwapTokenSearchStore } from '@/__swaps__/screens/Swap/resources/search/searchV2';
import { TOKEN_SEARCH_V2 } from '@/features/config/constants/experimental';
import { useExperimentalConfigStore } from '@/features/config/stores/experimentalConfigStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_CHAIN_ID, SOLANA_MAINNET_CHAIN } from '@/features/solana/core/chainId';
import { useSolanaBalancesAddress } from '@/features/solana/data/solanaBalancesStore';
import { type TokenSearchItem } from '@/features/token-search/core/tokenSearch';
import { fetchTokenSearch } from '@/features/token-search/data/tokenSearch';
import { useSwapsStore } from '@/state/swaps/swapsStore';

import { useSwapTokenSearchV2Results } from './useSwapTokenSearchV2Results';

vi.mock('@/features/token-search/data/tokenSearch', async importOriginal => ({
  ...(await importOriginal<typeof import('@/features/token-search/data/tokenSearch')>()),
  fetchTokenSearch: vi.fn(),
}));
vi.mock('@/features/config/stores/remoteConfig', () => import('@/features/config/stores/__mocks__/remoteConfig'));
vi.mock('@/state/swaps/swapsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useSwapsStore: createBaseStore<{ selectedOutputChainId: number }>(() => ({ selectedOutputChainId: 8453 })) };
});
vi.mock('@/handlers/web3', () => ({ getProvider: vi.fn() }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const ROOT_TAG = 101;
const searchTokens = vi.mocked(fetchTokenSearch);

// Each query answers with one verified token on Base named after the query, unless listed as failing
let failingQueries: string[] = [];
let shown: string | null | undefined;

function token(symbol: string, chainId: SupportedChainId): TokenSearchItem {
  return {
    id: symbol,
    token: {
      symbol,
      name: symbol,
      iconUrl: 'https://example.com/icon.png',
      verification: 'VERIFICATION_STATUS_VERIFIED',
      instances: [
        {
          assetId:
            chainId === SOLANA_CHAIN_ID
              ? `${SOLANA_MAINNET_CHAIN}/token:JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`
              : `eip155:${chainId}/erc20:0x${symbol.charCodeAt(0).toString(16).padStart(40, '0')}`,
          decimals: 18,
        },
      ],
    },
  };
}

function Probe() {
  const results = useSwapTokenSearchV2Results();
  shown = results === undefined ? undefined : (results?.verified[0]?.symbol ?? null);
  return null;
}

async function type(searchQuery: string, expected: string | null | undefined) {
  await act(async () => useSwapsSearchStore.setState({ searchQuery }));
  // While a query loads, the previous answer is shown too, so a failing query is checked only once it has failed
  if (failingQueries.includes(searchQuery)) {
    await vi.waitFor(() => expect(useSwapTokenSearchStore.getState().getStatus('isError')).toBe(true));
  }
  await vi.waitFor(() => expect(shown).toBe(expected));
}

beforeEach(() => {
  failingQueries = [];
  searchTokens.mockReset();
  useSwapTokenSearchStore.setState({ queryCache: {} });
  searchTokens.mockImplementation(async ({ query, chainIds }) => {
    if (failingQueries.includes(query)) throw new Error('offline');
    return {
      sections: [
        { type: 'SECTION_TYPE_TOP', items: [token(query.toUpperCase() || `DEFAULT-${chainIds?.[0]}`, chainIds?.[0] ?? ChainId.base)] },
      ],
    };
  });
  useExperimentalConfigStore.getState().setFlag(TOKEN_SEARCH_V2, true);
  useSwapsStore.setState({ selectedOutputChainId: ChainId.base });
  useSwapsSearchStore.setState({ searchQuery: '' });
  act(() => renderer.render(<Probe />, ROOT_TAG, undefined, undefined));
});

afterEach(() => {
  act(() => renderer.unmountComponentAtNode(ROOT_TAG));
});

it('keeps the last results shown when an edited query fails, including results served from the cache', async () => {
  failingQueries = ['usdcx', 'usdcz'];
  await type('usdc', 'USDC');
  await type('usdcx', 'USDC');

  await type('dai', 'DAI');
  await type('usdc', 'USDC');
  await type('usdcz', 'USDC');
});

it('loads defaults again when the field is cleared and isolates a failed first typed query', async () => {
  failingQueries = ['pepe'];
  await type('usdc', 'USDC');
  await type('', 'DEFAULT-8453');
  await type('pepe', null);
});

it('shows no results from another output chain when a search fails after switching chains', async () => {
  await type('brett', 'BRETT');
  failingQueries = ['brett'];
  await act(async () => useSwapsStore.setState({ selectedOutputChainId: ChainId.arbitrum }));
  await vi.waitFor(() => expect(useSwapTokenSearchStore.getState().getStatus('isError')).toBe(true));
  await vi.waitFor(() => expect(shown).toBeNull());
});

vi.mock('@/features/solana/data/solanaBalancesStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useSolanaBalancesAddress: createBaseStore<string | null>(() => null) };
});

it('never shows another chain while loading and returns to a populated cached default', async () => {
  await type('', 'DEFAULT-8453');
  searchTokens.mockImplementation(() => new Promise(() => {}));
  await act(async () => useSwapsStore.setState({ selectedOutputChainId: ChainId.arbitrum }));
  expect(shown).toBeNull();
  await act(async () => useSwapsSearchStore.setState({ searchQuery: 'eth' }));
  expect(shown).toBeNull();
  await act(async () => {
    useSwapsSearchStore.setState({ searchQuery: '' });
    useSwapsStore.setState({ selectedOutputChainId: ChainId.base });
  });
  await vi.waitFor(() => expect(shown).toBe('DEFAULT-8453'));
});

it.each([false, true])(
  'retains the matching cached default (empty: %s) during a failed refresh and replaces it on success',
  async empty => {
    await type('', 'DEFAULT-8453');
    searchTokens.mockResolvedValue(
      empty ? {} : { sections: [{ type: 'SECTION_TYPE_TOKENS', items: [token('CACHED', ChainId.arbitrum)] }] }
    );
    await act(async () => useSwapsStore.setState({ selectedOutputChainId: ChainId.arbitrum }));
    await vi.waitFor(() =>
      expect(
        useSwapTokenSearchStore.getState().getCacheEntry({ query: '', chainId: ChainId.arbitrum, includeSolana: false })?.data
      ).toBeTruthy()
    );
    expect(shown).toBe(empty ? null : 'CACHED');
    await act(async () => useSwapsStore.setState({ selectedOutputChainId: ChainId.base }));
    await vi.waitFor(() => expect(shown).toBe('DEFAULT-8453'));
    searchTokens.mockRejectedValue(new Error('offline'));
    await act(async () => useSwapsStore.setState({ selectedOutputChainId: ChainId.arbitrum }));
    expect(shown).toBe(empty ? null : 'CACHED');
    await act(async () => {
      await useSwapTokenSearchStore.getState().fetch(undefined, { force: true });
    });
    expect(useSwapTokenSearchStore.getState().getStatus('isError')).toBe(true);
    expect(shown).toBe(empty ? null : 'CACHED');
    searchTokens.mockResolvedValue({ sections: [{ type: 'SECTION_TYPE_TOKENS', items: [token('FRESH', ChainId.arbitrum)] }] });
    await act(async () => {
      await useSwapTokenSearchStore.getState().fetch(undefined, { force: true });
    });
    expect(shown).toBe('FRESH');
  }
);

it('separates Solana availability and restores EVM defaults when returning', async () => {
  await type('', 'DEFAULT-8453');
  await act(async () => {
    useSolanaBalancesAddress.setState('enabled');
    useSwapsStore.setState({ selectedOutputChainId: SOLANA_CHAIN_ID });
  });
  await vi.waitFor(() => expect(shown).toBe(`DEFAULT-${SOLANA_CHAIN_ID}`));
  await act(async () => useSolanaBalancesAddress.setState(null));
  expect(shown).toBeUndefined();
  await act(async () => useSwapsStore.setState({ selectedOutputChainId: ChainId.base }));
  await vi.waitFor(() => expect(shown).toBe('DEFAULT-8453'));
});
