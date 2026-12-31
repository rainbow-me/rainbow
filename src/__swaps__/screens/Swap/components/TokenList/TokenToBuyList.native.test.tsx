import React, { act, type ReactNode } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type SearchAsset, type TokenToBuyListItem } from '@/__swaps__/types/search';
import { type RainbowToken } from '@/entities/tokens';
import { ChainId } from '@/features/network/types/backendNetworks';

import { TokenToBuyList } from './TokenToBuyList';

type Row = { asset: SearchAsset; isFavorite: boolean };

const mocks = vi.hoisted(() => ({
  list: { isLoading: false, results: [] as unknown[], favorites: {} },
  renderRow: vi.fn<(props: Row) => null>(() => null),
  renderChains: vi.fn(() => null),
  renderEmpty: vi.fn(() => null),
  swapContext: { outputProgress: { value: 0 } },
}));

vi.mock('react-native-reanimated', () => ({
  default: {
    FlatList: ({
      ListEmptyComponent,
      data,
      keyExtractor,
      renderItem,
    }: {
      ListEmptyComponent: ReactNode;
      data: TokenToBuyListItem[];
      keyExtractor: (item: TokenToBuyListItem) => string;
      renderItem: (info: { item: TokenToBuyListItem }) => ReactNode;
    }) =>
      data.length ? data.map(item => <React.Fragment key={keyExtractor(item)}>{renderItem({ item })}</React.Fragment>) : ListEmptyComponent,
    View: () => null,
  },
  useAnimatedRef: () => ({ current: null }),
  useAnimatedStyle: () => ({}),
  useDerivedValue: () => ({}),
}));
vi.mock('@/__swaps__/screens/Swap/components/CoinRow', () => ({ COIN_ROW_WITH_PADDING_HEIGHT: 56, CoinRow: mocks.renderRow }));
vi.mock('@/__swaps__/screens/Swap/components/TokenList/ChainSelection', () => ({ ChainSelection: mocks.renderChains }));
vi.mock('@/__swaps__/screens/Swap/components/TokenList/ListEmpty', () => ({ ListEmpty: mocks.renderEmpty }));
vi.mock('@/__swaps__/screens/Swap/constants', () => ({ EXPANDED_INPUT_HEIGHT: 100 }));
vi.mock('@/__swaps__/screens/Swap/hooks/useSearchCurrencyLists', () => ({ useSearchCurrencyLists: () => mocks.list }));
vi.mock('@/__swaps__/screens/Swap/providers/swap-context', () => ({ useSwapContext: () => mocks.swapContext }));
vi.mock('@/__swaps__/screens/Swap/resources/search/searchV2', () => ({ useSwapsSearchStore: {} }));
vi.mock('@/__swaps__/utils/swaps', () => ({ getChainColorWorklet: vi.fn() }));
vi.mock('@/components/AnimatedComponents/AnimatedTextIcon', () => ({ AnimatedTextIcon: () => null }));
vi.mock('@/components/animations/animationConfigs', () => ({ TIMING_CONFIGS: {} }));
vi.mock('@/components/token-search/constants', () => ({ TOKEN_SEARCH_FOCUSED_INPUT_HEIGHT: 50 }));
vi.mock('@/design-system', () => ({ Box: ({ children }: { children: ReactNode }) => children, useColorMode: vi.fn() }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: { getState: () => ({ getSupportedChainIds: () => [1] }) },
}));
vi.mock('@/utils/deviceUtils', () => ({ DEVICE_WIDTH: 300 }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');

function token(index: number): SearchAsset {
  const address = `0x${index.toString(16).padStart(40, '0')}` as const;
  return {
    address,
    chainId: ChainId.mainnet,
    decimals: 18,
    highLiquidity: true,
    icon_url: `https://example.com/${index}.png`,
    isRainbowCurated: true,
    isVerified: true,
    mainnetAddress: address,
    name: `Token ${index}`,
    networks: { [ChainId.mainnet]: { address, decimals: 18 } },
    symbol: `T${index}`,
    uniqueId: `${address}_${ChainId.mainnet}`,
  };
}

/** Like the real hook, returns new row objects on every rebuild, even for unchanged tokens. */
async function showList(tokens: SearchAsset[], favorites: SearchAsset[] = []) {
  mocks.renderRow.mockClear();
  mocks.list = {
    isLoading: false,
    results: tokens.map(asset => ({
      ...asset,
      networks: { ...asset.networks },
      listItemType: 'coinRow',
      sectionId: 'verified',
    })),
    favorites: Object.fromEntries(favorites.map(asset => [asset.uniqueId, asset as RainbowToken])),
  };
  await act(async () => renderer.render(<TokenToBuyList />, 154, undefined, undefined));
  return mocks.renderRow.mock.calls.map(([{ asset, isFavorite }]) => ({ name: asset.name, icon: asset.icon_url, isFavorite }));
}

const tokens = Array.from({ length: 20 }, (_, index) => token(index + 1));

beforeEach(async () => {
  mocks.renderEmpty.mockClear();
  await showList(tokens);
});

afterEach(async () => {
  await act(async () => renderer.unmountComponentAtNode(154));
});

it('renders no rows again when the list is rebuilt with the same tokens', async () => {
  expect(mocks.renderRow).toHaveBeenCalledTimes(20);
  expect(await showList(tokens)).toEqual([]);
});

it('renders only the row whose star changed', async () => {
  const row = { name: 'Token 3', icon: 'https://example.com/3.png' };
  expect(await showList(tokens, [tokens[2]])).toEqual([{ ...row, isFavorite: true }]);
  expect(await showList(tokens)).toEqual([{ ...row, isFavorite: false }]);
});

it.each([
  ['name', { name: 'Renamed' }, { name: 'Renamed', icon: 'https://example.com/3.png' }],
  ['icon', { icon_url: 'https://example.com/new.png' }, { name: 'Token 3', icon: 'https://example.com/new.png' }],
])('renders only the row whose %s changed', async (_field, change, expected) => {
  expect(await showList(tokens.with(2, { ...tokens[2], ...change }))).toEqual([{ ...expected, isFavorite: false }]);
});

it.each([true, false])('keeps the chain selector while loading, and only reports no results once loaded (loading: %s)', async isLoading => {
  mocks.renderChains.mockClear();
  mocks.list = { isLoading, results: [], favorites: {} };
  await act(async () => renderer.render(<TokenToBuyList />, 154, undefined, undefined));
  expect(mocks.renderChains).toHaveBeenCalled();
  expect(mocks.renderEmpty).toHaveBeenCalledTimes(isLoading ? 0 : 1);
});
