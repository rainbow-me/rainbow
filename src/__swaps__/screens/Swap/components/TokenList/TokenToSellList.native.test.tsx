import React, { act, type ReactNode } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { expect, it, vi } from 'vitest';

import { TokenToSellList } from './TokenToSellList';

const mocks = vi.hoisted(() => {
  const asset = {
    uniqueId: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48_1',
    balance: { display: '12.5 USDC' },
    native: { balance: { display: '$12.49' } },
  };
  return { asset, userAssets: new Map([[asset.uniqueId, asset]]), renderRow: vi.fn<(props: object) => null>(() => null) };
});

vi.mock('react-native-reanimated', () => ({
  default: {
    FlatList: ({ data, renderItem }: { data: string[]; renderItem: (info: { item: string }) => ReactNode }) =>
      data.map(item => <React.Fragment key={item}>{renderItem({ item })}</React.Fragment>),
    View: () => null,
  },
  runOnUI: (fn: unknown) => fn,
  useAnimatedRef: () => ({ current: null }),
  useAnimatedStyle: () => ({}),
  useDerivedValue: () => ({}),
}));
vi.mock('@/__swaps__/screens/Swap/components/CoinRow', () => ({ COIN_ROW_WITH_PADDING_HEIGHT: 56, CoinRow: mocks.renderRow }));
vi.mock('@/__swaps__/screens/Swap/components/TokenList/ChainSelection', () => ({ ChainSelection: () => null }));
vi.mock('@/__swaps__/screens/Swap/components/TokenList/ListEmpty', () => ({ ListEmpty: () => null }));
vi.mock('@/__swaps__/screens/Swap/constants', () => ({ EXPANDED_INPUT_HEIGHT: 100 }));
vi.mock('@/__swaps__/screens/Swap/providers/evm-swap-provider', () => ({ useEvmSwapContext: () => ({}) }));
vi.mock('@/analytics', () => ({ analytics: {} }));
vi.mock('@/components/navbar/constants', () => ({ NAVBAR_HEIGHT_WITH_PADDING: 50 }));
vi.mock('@/components/token-search/constants', () => ({ TOKEN_SEARCH_FOCUSED_INPUT_HEIGHT: 50 }));
vi.mock('@/hooks/useDelayedMount', () => ({ useDelayedMount: () => true }));
vi.mock('@/languages', () => ({ t: () => '', l: { exchange: {} } }));
vi.mock('@/state/assets/userAssets', () => ({
  useUserAssetsStore: (selector: (state: object) => unknown) => selector({ userAssets: mocks.userAssets }),
}));
vi.mock('@/state/assets/userAssetsSearch', () => ({
  userAssetsSearchActions: {},
  useUserAssetSearchResults: () => [mocks.asset.uniqueId],
}));
vi.mock('@/state/swaps/swapsStore', () => ({ swapsStore: { getState: () => ({}) } }));
vi.mock('@/utils/deviceUtils', () => ({ DEVICE_WIDTH: 300 }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');

it('shows the token amount as the subtitle and its cash value as the balance', async () => {
  await act(async () => renderer.render(<TokenToSellList />, 154, undefined, undefined));
  expect(mocks.renderRow).toHaveBeenCalledOnce();
  expect(mocks.renderRow.mock.calls[0][0]).toMatchObject({ asset: mocks.asset, subtitle: '12.5 USDC', balance: '$12.49' });
  await act(async () => renderer.unmountComponentAtNode(154));
});
