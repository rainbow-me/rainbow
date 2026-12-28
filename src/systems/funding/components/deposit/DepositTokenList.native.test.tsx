import React, { act, type ReactNode } from 'react';

import { type SharedValue } from 'react-native-reanimated';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { expect, it, vi } from 'vitest';

import { DepositTokenList } from './DepositTokenList';

type Asset = typeof mocks.asset;

const mocks = vi.hoisted(() => {
  const asset = {
    uniqueId: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48_1',
    chainId: 1,
    balance: { display: '12.5 USDC' },
    native: { balance: { display: '$12.49' } },
  };
  return { asset, userAssets: new Map([[asset.uniqueId, asset]]), renderRow: vi.fn<(props: object) => null>(() => null) };
});

vi.mock('@legendapp/list', () => ({
  LegendList: ({ data, renderItem }: { data: Asset[]; renderItem: (info: { item: Asset }) => ReactNode }) =>
    data.map(item => <React.Fragment key={item.uniqueId}>{renderItem({ item })}</React.Fragment>),
}));
vi.mock('react-native-reanimated', () => ({ default: { View: () => null }, useAnimatedStyle: () => ({}) }));
vi.mock('@/__swaps__/screens/Swap/components/CoinRow', () => ({ CoinRow: mocks.renderRow }));
vi.mock('@/components/buttons/GestureHandlerButton', () => ({ GestureHandlerButton: () => null }));
vi.mock('@/components/navbar/constants', () => ({ NAVBAR_HEIGHT_WITH_PADDING: 50 }));
vi.mock('@/components/token-search/constants', () => ({ TOKEN_SEARCH_FOCUSED_INPUT_HEIGHT: 50 }));
vi.mock('@/components/token-search/TokenSearchNotFound', () => ({ TokenSearchNotFound: () => null }));
vi.mock('@/components/utilities/DelayedMount', () => ({ DelayedMount: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/design-system', () => ({
  AnimatedText: () => null,
  Bleed: () => null,
  Box: ({ children }: { children: ReactNode }) => children,
  globalColors: { white100: '#FFFFFF' },
  Inline: () => null,
  Separator: () => null,
  Stack: () => null,
  Text: () => null,
  useColorMode: () => ({ isDarkMode: false }),
}));
vi.mock('@/design-system/utils/opacity', () => ({ opacity: () => '' }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({ useBackendNetworksStore: () => ({}) }));
vi.mock('@/hooks/useAccountAccentColor', () => ({ useAccountAccentColor: () => ({ accentColor: '#000000' }) }));
vi.mock('@/languages', () => ({ t: () => '', l: { exchange: {} } }));
vi.mock('@/navigation/Navigation', () => ({ default: {} }));
vi.mock('@/navigation/routesNames', () => ({ default: {} }));
vi.mock('@/state/assets/userAssets', () => ({
  useUserAssetsStore: (selector: (state: object) => unknown) => selector({ getChainsWithBalance: () => [], userAssets: mocks.userAssets }),
}));
vi.mock('@/state/assets/userAssetsSearch', () => ({ useUserAssetSearchResults: () => [mocks.asset.uniqueId] }));
vi.mock('@/state/wallets/walletsStore', () => ({ useAccountAddress: () => '0x1' }));
vi.mock('@/utils/deviceUtils', () => ({ DEVICE_WIDTH: 300 }));
vi.mock('@/utils/safeAreaInsetValues', () => ({ default: { bottom: 0 } }));
vi.mock('../../constants', () => ({ EXPANDED_INPUT_HEIGHT: 100, NavigationSteps: { SEARCH_FOCUSED: 2 } }));
vi.mock('../../contexts/DepositContext', () => ({
  useDepositContext: () => ({ depositActions: {}, useDepositStore: (selector: (state: object) => unknown) => selector({}) }),
}));
vi.mock('./SearchInput', () => ({ SearchInput: () => null }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');

it('shows the token amount as the subtitle and its cash value as the balance', async () => {
  const inputProgress = { value: 0 } as SharedValue<number>;
  await act(async () => renderer.render(<DepositTokenList inputProgress={inputProgress} />, 154, undefined, undefined));
  expect(mocks.renderRow).toHaveBeenCalledOnce();
  expect(mocks.renderRow.mock.calls[0][0]).toMatchObject({ asset: mocks.asset, subtitle: '12.5 USDC', balance: '$12.49' });
  await act(async () => renderer.unmountComponentAtNode(154));
});
