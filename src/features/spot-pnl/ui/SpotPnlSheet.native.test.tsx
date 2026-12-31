import React, { act, type ReactElement } from 'react';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, expect, it, vi } from 'vitest';

import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { SpotPnlSheet } from './SpotPnlSheet';

const address = '0xAbCd000000000000000000000000000000000000';
const token = createBaseStore(() => ({ id: `${address}:1` as string | null }));
const wallet = createBaseStore(() => ({ accountAddress: '0x123' }));
const mocks = vi.hoisted(() => ({
  route: { address: '0xabcd000000000000000000000000000000000000', chainId: 1, walletAddress: '0x123' },
  content: undefined as ReactElement<{ tradesStore?: unknown }> | undefined,
  sharedTrades: vi.fn(),
}));
vi.mock('@/navigation/RouteContext', () => ({ useRoute: () => ({ params: mocks.route }) }));
vi.mock('@/state/wallets/walletsStore', () => ({ useWalletsStore: (selector: Parameters<typeof wallet>[0]) => wallet(selector) }));
vi.mock('../data/tokenTradesStore', () => ({
  useSpotPnlTokenId: (selector: (id: string | null) => unknown) => token(state => selector(state.id)),
  useTokenTradesStore: mocks.sharedTrades,
  createTokenTradesStore: vi.fn(),
}));
vi.mock('@/components/PanelSheet/PanelSheet', () => ({
  PanelSheet: ({ children }: { children: typeof mocks.content }) => {
    mocks.content = children;
    return null;
  },
}));
vi.mock('@/analytics', () => ({ analytics: { track: vi.fn() } }));
vi.mock('@/components/animations/ButtonPressAnimation', () => ({ ButtonPressAnimation: () => null }));
vi.mock('@/components/coin-icon/RainbowCoinIcon', () => ({ default: () => null }));
vi.mock('@/design-system', () => ({ Box: () => null, Separator: () => null, Text: () => null, TextShadow: () => null }));
vi.mock('@/screens/change-wallet/components/AddressAvatar', () => ({ AddressAvatar: () => null }));
vi.mock('@/hooks/useWalletAsset', () => ({ useWalletAsset: vi.fn() }));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({ useSolanaBalancesAddress: () => '0x123' }));
vi.mock('@/features/currency/stores/currencyConversionStore', () => ({ useCurrencyConversionStore: vi.fn() }));
vi.mock('@/features/ens/data/stores/imageStore', () => ({ useEnsImageStore: vi.fn() }));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({ userAssetsStoreManager: vi.fn() }));
vi.mock('@/navigation/Navigation', () => ({ default: {} }));
vi.mock('@/theme/ThemeContext', () => ({ useTheme: vi.fn() }));
vi.mock('@/resources/assets/externalAssetsQuery', () => ({ useExternalToken: vi.fn() }));
vi.mock('./useCirculatingSupply', () => ({ useCirculatingSupply: vi.fn() }));
vi.mock('./useTokenPrice', () => ({ useTokenPrice: vi.fn() }));

vi.mock('@/components/animations/animationConfigs', () => ({ SPRING_CONFIGS: { sheetTransition: { mass: 1, damping: 1, stiffness: 1 } } }));
vi.mock('react-native-reanimated', async () => {
  const { convertToRGBA, isColor } = await vi.importActual<typeof import('react-native-reanimated')>(
    'react-native-reanimated/lib/module/Colors'
  );
  return {
    convertToRGBA,
    isColor,
    LinearTransition: { springify: () => ({ mass: () => ({ damping: () => ({ stiffness: () => ({}) }) }) }) },
  };
});

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
function render() {
  act(() => renderer.render(<SpotPnlSheet />, 142, undefined, undefined));
}
afterEach(() => {
  act(() => renderer.unmountComponentAtNode(142));
});

it('uses the shared trades for casing-only differences and updates when the viewed token changes', () => {
  render();
  expect(mocks.content?.props.tradesStore).toBe(mocks.sharedTrades);
  act(() => token.setState({ id: `${address}:8453` }));
  expect(mocks.content?.props.tradesStore).toBeUndefined();
  act(() => token.setState({ id: `${address}:1` }));
  expect(mocks.content?.props.tradesStore).toBe(mocks.sharedTrades);
  act(() => token.setState({ id: null }));
  expect(mocks.content?.props.tradesStore).toBeUndefined();
  act(() => token.setState({ id: `${address}:1` }));
  act(() => wallet.setState({ accountAddress: '0x456' }));
  expect(mocks.content?.props.tradesStore).toBeUndefined();
});

it('keeps Solana token identity case-sensitive when selecting shared trades', () => {
  mocks.route.address = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
  mocks.route.chainId = SOLANA_CHAIN_ID;
  token.setState({ id: `${mocks.route.address.toLowerCase()}:${SOLANA_CHAIN_ID}` });
  render();
  expect(mocks.content?.props.tradesStore).toBeUndefined();
  act(() => token.setState({ id: `${mocks.route.address}:${SOLANA_CHAIN_ID}` }));
  expect(mocks.content?.props.tradesStore).toBe(mocks.sharedTrades);
});
