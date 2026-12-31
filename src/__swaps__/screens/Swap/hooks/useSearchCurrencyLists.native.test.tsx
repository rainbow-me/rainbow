import React, { act } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { TOKEN_SEARCH_V2 } from '@/features/config/constants/experimental';
import { useExperimentalConfigStore } from '@/features/config/stores/experimentalConfigStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSolanaBalancesAddress } from '@/features/solana/data/solanaBalancesStore';
import { fetchTokenSearch } from '@/features/token-search/data/tokenSearch';
import { useSwapsStore } from '@/state/swaps/swapsStore';

import { useSwapsSearchStore, useSwapTokenSearchStore } from '../resources/search/searchV2';
import { useSearchCurrencyLists } from './useSearchCurrencyLists';

const mocks = vi.hoisted(() => ({ recentSwaps: [] as unknown[], popular: [] as unknown[] }));

vi.mock('@/features/token-search/data/tokenSearch', async importOriginal => ({
  ...(await importOriginal<typeof import('@/features/token-search/data/tokenSearch')>()),
  fetchTokenSearch: vi.fn(),
}));
vi.mock('@/features/config/stores/remoteConfig', () => import('@/features/config/stores/__mocks__/remoteConfig'));
vi.mock('@/state/swaps/swapsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return {
    useSwapsStore: createBaseStore(() => ({
      inputAsset: null,
      selectedOutputChainId: 8453 as number,
      getRecentSwapsByChain: () => mocks.recentSwaps,
    })),
  };
});
vi.mock('@/features/solana/data/solanaBalancesStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useSolanaBalancesAddress: createBaseStore<string | null>(() => null) };
});
vi.mock('@/handlers/web3', () => ({ addHexPrefix: (address: string) => address, getProvider: vi.fn() }));
vi.mock('@/handlers/assets', () => ({ isNativeAsset: () => false }));
vi.mock('@/analytics', () => ({ analytics: { track: vi.fn(), event: {} } }));
vi.mock('@/resources/favorites', () => ({ getFavoriteAssets: () => [], useFavorites: () => ({ favoritesMetadata: {} }) }));
vi.mock('../resources/search/discovery', () => ({ usePopularTokensStore: () => mocks.popular }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const ROOT_TAG = 163;
const searchTokens = vi.mocked(fetchTokenSearch);

let list: ReturnType<typeof useSearchCurrencyLists>;
function Probe() {
  list = useSearchCurrencyLists();
  return null;
}
const symbols = () => list.results.flatMap(item => (item.listItemType === 'coinRow' ? [item.symbol] : []));

async function show({ chainId = ChainId.base, query = '' }: { chainId?: SupportedChainId; query?: string }) {
  await act(async () => {
    useSwapsStore.setState({ selectedOutputChainId: chainId });
    useSwapsSearchStore.setState({ searchQuery: query });
  });
  await act(async () => renderer.render(<Probe />, ROOT_TAG, undefined, undefined));
}

beforeEach(() => {
  mocks.recentSwaps = [];
  mocks.popular = [];
  searchTokens.mockReset().mockResolvedValue({});
  useSwapTokenSearchStore.setState({ queryCache: {} });
  useExperimentalConfigStore.getState().setFlag(TOKEN_SEARCH_V2, true);
  useSolanaBalancesAddress.setState(null);
});

afterEach(async () => {
  await act(async () => renderer.unmountComponentAtNode(ROOT_TAG));
});

it('is loading until the first answer, and not after a failure', async () => {
  let fail!: (error: Error) => void;
  searchTokens.mockImplementation(() => new Promise((_resolve, reject) => (fail = reject)));
  await show({ query: 'first' });
  await vi.waitFor(() => expect(searchTokens).toHaveBeenCalled());
  expect(list.isLoading).toBe(true);
  await act(async () => fail(new Error('offline')));
  await vi.waitFor(() => expect(list.isLoading).toBe(false));

  searchTokens.mockResolvedValue({});
  await show({ query: 'second' });
  await vi.waitFor(() => expect(list.isLoading).toBe(false));
});

it('finds a listed token by its checksummed address', async () => {
  const usdc = TEST_SWAP_ASSETS['base-usdc'];
  mocks.popular = [{ ...usdc, address: usdc.address.toLowerCase() }];
  await show({ query: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' });
  expect(symbols()).toEqual(['USDC']);
});

it('finds a Solana token only by its exact address, and hides recent ones while Solana is off', async () => {
  const bonk = TEST_SWAP_ASSETS.bonk;
  mocks.recentSwaps = [{ ...bonk, swappedAt: 1 }];
  useSolanaBalancesAddress.setState('EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS');
  await show({ chainId: SOLANA_CHAIN_ID, query: bonk.address });
  expect(symbols()).toEqual([bonk.symbol]);
  await act(async () => useSolanaBalancesAddress.setState(null));
  expect(symbols()).toEqual([]);
});
