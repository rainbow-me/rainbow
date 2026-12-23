import React, { act } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useDiscoverSearchStore } from '@/__swaps__/screens/Swap/resources/search/searchV2';
import { type EnrichedExchangeAsset } from '@/components/ExchangeAssetList';
import { getUniqueId } from '@/entities/assetId';
import { SOLANA, TOKEN_SEARCH_V2 } from '@/features/config/constants/experimental';
import { useExperimentalConfigStore } from '@/features/config/stores/experimentalConfigStore';
import { useDiscoverSearchChainId, useDiscoverSearchQueryStore } from '@/features/discover/stores/discoverSearchQueryStore';
import fixture from '@/features/network/__fixtures__/networks.json';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId, type BackendNetwork } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID, SOLANA_MAINNET_CHAIN } from '@/features/solana/core/chainId';
import { fetchTokenSearch } from '@/features/token-search/data/tokenSearch';
import Routes from '@/navigation/routesNames';

import { DiscoverSearch } from './DiscoverSearch';

type ListProps = {
  listItems: { key: string; data: EnrichedExchangeAsset[] }[];
  itemProps: { onPress: (item: EnrichedExchangeAsset) => void };
};

const mocks = vi.hoisted(() => ({
  list: undefined as unknown,
  navigate: vi.fn(),
  favorites: {} as Record<string, unknown>,
  held: {} as Record<string, unknown>,
}));

vi.mock('react-native', async original => ({
  ...(await original<typeof import('react-native')>()),
  View: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock('@/components/CurrencySelectionList', () => ({
  default: (props: unknown) => {
    mocks.list = props;
    return null;
  },
}));
vi.mock('@/navigation/Navigation', () => ({ default: { handleAction: mocks.navigate } }));
vi.mock('@/utils/ethereumUtils', () => ({ default: { getAccountAsset: (id: string) => mocks.held[id.toLowerCase()] } }));
vi.mock('@/resources/favorites', async importOriginal => ({
  ...(await importOriginal<typeof import('@/resources/favorites')>()),
  useFavorites: () => ({ favoritesMetadata: mocks.favorites }),
}));
vi.mock('@/analytics', () => ({ analytics: { event: {}, track: vi.fn() } }));
vi.mock('@/components/Discover/DiscoverScreenContext', () => ({
  useDiscoverScreenContext: () => ({ cancelSearch: vi.fn(), sectionListRef: { current: null } }),
}));
vi.mock('@/features/discover/components/DiscoverHeader', () => ({ DISCOVER_HEADER_HEIGHT: 50 }));
vi.mock('@/framework/ui/hooks/useHardwareBack', () => ({ useHardwareBackOnFocus: vi.fn() }));
vi.mock('@/navigation/constants', () => ({ TAB_BAR_HEIGHT: 80 }));
vi.mock('@/theme/ThemeContext', () => ({ useTheme: () => ({ colors: {} }) }));
vi.mock('@/utils/deviceUtils', () => ({ deviceUtils: { dimensions: { height: 844 } } }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0 }) }));
vi.mock('@/handlers/web3', () => ({
  getProvider: vi.fn(),
  addHexPrefix: (value: string) => (value.startsWith('0x') ? value : `0x${value}`),
}));
vi.mock('@/state/swaps/swapsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useSwapsStore: createBaseStore(() => ({ selectedOutputChainId: 1 })) };
});
vi.mock('@/features/solana/data/solanaBalancesStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useSolanaBalancesAddress: createBaseStore<string | null>(() => null) };
});
vi.mock('@/features/config/stores/remoteConfig', () => import('@/features/config/stores/__mocks__/remoteConfig'));
vi.mock('@/features/token-search/data/tokenSearch', async importOriginal => ({
  ...(await importOriginal<typeof import('@/features/token-search/data/tokenSearch')>()),
  fetchTokenSearch: vi.fn(),
}));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const ROOT_TAG = 105;
const searchTokens = vi.mocked(fetchTokenSearch);
const MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const WSOL = 'So11111111111111111111111111111111111111112';
const EVM_TOKEN = '0x' + 'a'.repeat(40);

const [mainnet, solana] = [1, SOLANA_CHAIN_ID].map(
  id => fixture.networks.find(network => Number(network.id) === id) as unknown as BackendNetwork<SupportedChainId>
);

function setSolanaCapability(enabled: boolean) {
  const network = { ...solana, internal: false, enabledServices: { ...solana.enabledServices, tokenSearch: { enabled } } };
  useBackendNetworksStore.setState({ backendNetworks: [mainnet, network as typeof solana] });
}

function token(symbol: string, assetId: string, decimals?: number) {
  return {
    id: assetId,
    token: { symbol, name: symbol, verification: 'VERIFICATION_STATUS_VERIFIED' as const, instances: [{ assetId, decimals }] },
  };
}

const list = () => mocks.list as ListProps;
const rows = (key?: string) =>
  list()
    .listItems.filter(section => !key || section.key.startsWith(key))
    .flatMap(section => section.data);
const symbols = () => rows().map(row => row.symbol);
const lastRequest = () => searchTokens.mock.lastCall?.[0];

const set = (state: Partial<ReturnType<typeof useDiscoverSearchQueryStore.getState>>) =>
  act(async () => useDiscoverSearchQueryStore.setState(state));
const refresh = () => act(async () => void (await useDiscoverSearchStore.getState().fetch(undefined, { force: true })));

beforeEach(async () => {
  mocks.favorites = {};
  mocks.held = {};
  mocks.navigate.mockReset();
  searchTokens.mockReset().mockImplementation(async ({ query, chainIds }) => {
    const chain = chainIds?.length === 1 ? chainIds[0] : 'all';
    const assetId = chain === SOLANA_CHAIN_ID ? `${SOLANA_MAINNET_CHAIN}/token:${MINT}` : `eip155:1/erc20:${EVM_TOKEN}`;
    return { sections: [{ type: 'SECTION_TYPE_TOKENS', items: [token(`${query || 'default'}-${chain}`, assetId, 6)] }] };
  });
  useDiscoverSearchStore.setState({ queryCache: {} });
  useExperimentalConfigStore.getState().setFlag(TOKEN_SEARCH_V2, true);
  useExperimentalConfigStore.getState().setFlag(SOLANA, true);
  setSolanaCapability(true);
  useDiscoverSearchQueryStore.setState({ isSearching: true, searchQuery: '', selectedChainId: undefined });
  await act(async () => renderer.render(<DiscoverSearch />, ROOT_TAG, undefined, undefined));
  await refresh();
});

afterEach(() => {
  act(() => renderer.unmountComponentAtNode(ROOT_TAG));
});

it('requests mainnet defaults, all networks when typed, and only the selected network after a choice', async () => {
  expect(symbols()).toEqual(['default-1']);

  await set({ searchQuery: 'jup' });
  await vi.waitFor(() => expect(symbols()).toEqual(['jup-all']));
  expect(lastRequest()?.chainIds).toEqual([ChainId.mainnet, SOLANA_CHAIN_ID]);

  await set({ selectedChainId: SOLANA_CHAIN_ID });
  await vi.waitFor(() => expect(symbols()).toEqual([`jup-${SOLANA_CHAIN_ID}`]));
  expect(lastRequest()?.chainIds).toEqual([SOLANA_CHAIN_ID]);

  await set({ searchQuery: '' });
  await vi.waitFor(() => expect(symbols()).toEqual([`default-${SOLANA_CHAIN_ID}`]));
  expect(lastRequest()).toMatchObject({ query: '', category: 'CATEGORY_TOKENS', chainIds: [SOLANA_CHAIN_ID] });

  await set({ searchQuery: MINT });
  await vi.waitFor(() => expect(symbols()).toEqual([`${MINT}-${SOLANA_CHAIN_ID}`]));
  expect(lastRequest()?.query).toBe(MINT);
});

it('never shows another network while loading, and returns to its cached list', async () => {
  searchTokens.mockImplementation(() => new Promise(() => {}));
  // The same network keeps its list while a query loads
  await set({ searchQuery: 'eth' });
  expect(symbols()).toEqual(['default-1']);

  await set({ searchQuery: '', selectedChainId: SOLANA_CHAIN_ID });
  expect(symbols()).toEqual([]);

  await set({ selectedChainId: undefined });
  expect(symbols()).toEqual(['default-1']);
});

it('keeps a cached populated or empty list when its refresh fails, and shows nothing for a failed new query', async () => {
  searchTokens.mockRejectedValue(new Error('offline'));
  await refresh();
  expect(useDiscoverSearchStore.getState().getStatus('isError')).toBe(true);
  expect(symbols()).toEqual(['default-1']);

  await set({ searchQuery: 'pepe' });
  await vi.waitFor(() => expect(symbols()).toEqual([]));

  // The serializer omits empty sections
  searchTokens.mockResolvedValue({});
  await set({ searchQuery: '', selectedChainId: SOLANA_CHAIN_ID });
  await refresh();
  searchTokens.mockRejectedValue(new Error('offline'));
  await refresh();
  expect(symbols()).toEqual([]);
  const { searchQuery: query, selectedChainId: chainId } = useDiscoverSearchQueryStore.getState();
  const chainIds = `${ChainId.mainnet},${SOLANA_CHAIN_ID}`;
  expect(useDiscoverSearchStore.getState().getCacheEntry({ query, chainId, chainIds, tokenSearchV2: true })?.data).toEqual({
    verifiedAssets: [],
    highLiquidityAssets: [],
    lowLiquidityAssets: [],
  });

  await set({ selectedChainId: undefined });
  expect(symbols()).toEqual(['default-1']);
});

it.each(['capability', 'flag'])('drops a Solana selection when the %s turns off', async gate => {
  await set({ selectedChainId: SOLANA_CHAIN_ID });
  await vi.waitFor(() => expect(symbols()).toEqual([`default-${SOLANA_CHAIN_ID}`]));

  await act(async () => (gate === 'flag' ? useExperimentalConfigStore.getState().setFlag(SOLANA, false) : setSolanaCapability(false)));
  expect(useDiscoverSearchChainId.getState()).toBeUndefined();
  await vi.waitFor(() => expect(symbols()).toEqual(['default-1']));

  await set({ searchQuery: 'jup' });
  await vi.waitFor(() => expect(symbols()).toEqual(['jup-1']));
  expect(lastRequest()?.chainIds).toEqual([ChainId.mainnet]);
});

it('lists the favorites saved on the selected network', async () => {
  const favorite = (symbol: string, address: string, chainId: SupportedChainId) => ({
    [getUniqueId(address as never, chainId)]: {
      symbol,
      name: symbol,
      address,
      chainId,
      decimals: 6,
      networks: { [chainId]: { address, decimals: 6 } },
    },
  });
  mocks.favorites = { ...favorite('JUP', MINT, SOLANA_CHAIN_ID), ...favorite('EVM', EVM_TOKEN, ChainId.mainnet) };

  // An address pasted with an invalid checksum still matches
  await set({ searchQuery: EVM_TOKEN.replace('a', 'A') });
  expect(rows('favorites').map(row => row.symbol)).toEqual(['EVM']);

  await set({ searchQuery: MINT, selectedChainId: SOLANA_CHAIN_ID });
  expect(rows('favorites').map(row => [row.symbol, row.address, row.uniqueId])).toEqual([['JUP', MINT, `${MINT}_${SOLANA_CHAIN_ID}`]]);

  await set({ searchQuery: MINT.toLowerCase() });
  expect(rows('favorites')).toEqual([]);
});

it('opens native SOL and wrapped SOL as different tokens, with omitted decimals read as zero', async () => {
  searchTokens.mockResolvedValue({
    sections: [
      {
        type: 'SECTION_TYPE_TOKENS',
        items: [
          token('SOL', `${SOLANA_MAINNET_CHAIN}/native:${NATIVE_SOL_ADDRESS}`, 9),
          token('WSOL', `${SOLANA_MAINNET_CHAIN}/token:${WSOL}`, 9),
          token('NODEC', `${SOLANA_MAINNET_CHAIN}/token:${MINT}`),
        ],
      },
    ],
  });
  await set({ selectedChainId: SOLANA_CHAIN_ID });
  await vi.waitFor(() => expect(symbols()).toEqual(['SOL', 'WSOL', 'NODEC']));

  for (const row of rows()) list().itemProps.onPress(row);
  expect(mocks.navigate.mock.calls.map(([route, params]) => [route, params.address, params.chainId, params.asset.decimals])).toEqual([
    [Routes.EXPANDED_ASSET_SHEET_V2, NATIVE_SOL_ADDRESS, SOLANA_CHAIN_ID, 9],
    [Routes.EXPANDED_ASSET_SHEET_V2, WSOL, SOLANA_CHAIN_ID, 9],
    [Routes.EXPANDED_ASSET_SHEET_V2, MINT, SOLANA_CHAIN_ID, 0],
  ]);
});

it('opens a held EVM token with its holding', async () => {
  const [row] = rows();
  const holding = { symbol: 'HELD', price: { value: 2 } };
  mocks.held[row.uniqueId] = holding;
  list().itemProps.onPress(row);
  expect(mocks.navigate).toHaveBeenCalledWith(Routes.EXPANDED_ASSET_SHEET_V2, {
    asset: holding,
    address: EVM_TOKEN,
    chainId: ChainId.mainnet,
  });
});
