import React, { act } from 'react';

import { type createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { navigateToSwaps } from '@/__swaps__/screens/Swap/navigateToSwaps';
import { ChainId } from '@/features/network/types/backendNetworks';
import { NATIVE_SOL_ADDRESS, WRAPPED_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSolanaWalletBalance } from '@/features/solana/data/solanaWalletBalanceStore';
import { type BasicAsset } from '@/screens/expandedAssetSheet/context/ExpandedAssetSheetContext';

import { ExpandedAssetSheet } from '../ExpandedAssetSheet';
import { SHEET_FOOTER_HEIGHT } from './SheetFooter';

const state = vi.hoisted(() => ({
  asset: {} as BasicAsset,
  owned: true,
  evmChains: [] as number[],
  swapEnabled: true,
  supported: true,
  testnet: false,
  stockPerpSymbol: undefined as string | undefined,
  buyEth: vi.fn(() => null),
  send: vi.fn(() => null),
  buttons: new Map<string, () => void>(),
  contentPadding: 0,
}));
vi.mock('react-native', async () => ({
  ...(await vi.importActual<typeof import('react-native')>('react-native')),
  View: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock('react-native-reanimated', async () => {
  const { useRef } = await import('react');
  const { View } = await import('react-native');
  return {
    default: { View },
    FadeIn: { duration: () => ({}) },
    FadeOut: { duration: () => ({}) },
    LayoutAnimationConfig: ({ children }: React.PropsWithChildren) => children,
    useSharedValue: <T,>(value: T) => useRef({ value }).current,
    useAnimatedStyle: (read: () => unknown) => read(),
    withTiming: (value: number) => value,
  };
});
vi.mock('@/components/animations/animationConfigs', () => ({ easing: { inOut: { quad: (value: number) => value } } }));
vi.mock('@/__swaps__/screens/Swap/navigateToSwaps', () => ({ navigateToSwaps: vi.fn() }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 20 }) }));
vi.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { asset: state.asset, address: state.asset.address, chainId: state.asset.chainId } }),
  useFocusEffect: vi.fn(),
}));
vi.mock('@/features/charts/stores/chartsStore', () => ({ chartsActions: { setToken: vi.fn() } }));
vi.mock('../hooks/useListedPerpMarket', () => ({ useListedPerpMarket: (symbol?: string) => (symbol ? { symbol } : undefined) }));
vi.mock('./TradePerpButton', () => ({
  TradePerpButton: () => {
    state.buttons.set('trade-perp', vi.fn());
    return null;
  },
}));
vi.mock('@/components/easing-gradient/EasingGradient', () => ({ EasingGradient: () => null }));
vi.mock('@/components/sheet', async () => ({
  SlackSheet: ({ children }: React.PropsWithChildren) => children,
  BuyActionButton: () => state.buyEth(),
  SwapActionButton: (await import('@/components/sheet/sheet-action-buttons/SwapActionButton')).default,
}));
vi.mock('@/components/sheet/sheet-action-buttons/SheetActionButton', () => ({
  default: ({ testID, onPress }: { testID: string; onPress: () => void }) => {
    state.buttons.set(testID, onPress);
    return null;
  },
}));
vi.mock('@/features/transfer/components/SendActionButton', () => ({ SendActionButton: () => state.send() }));
vi.mock('@/design-system', () => {
  const Container = ({ children }: React.PropsWithChildren) => children;
  return {
    Box: ({
      children,
      paddingTop,
      paddingBottom,
    }: React.PropsWithChildren<{ paddingTop?: unknown; paddingBottom?: { custom: number } }>) => {
      if (paddingTop) state.contentPadding = paddingBottom?.custom ?? 0;
      return children;
    },
    Column: Container,
    Columns: Container,
    Inline: Container,
    Text: Container,
    TextIcon: Container,
    AccentColorProvider: Container,
    ColorModeProvider: Container,
    useColorMode: () => ({ colorMode: 'dark', isDarkMode: true }),
  };
});
vi.mock('@/features/config/stores/remoteConfig', () => ({
  useRemoteConfig: () => ({ swagg_enabled: state.swapEnabled, f2c_enabled: true, perps_enabled: true }),
}));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      getSwapSupportedChainIds: () => (state.supported ? [ChainId.mainnet, SOLANA_CHAIN_ID] : []),
      getChainsName: () => ({ [ChainId.mainnet]: 'mainnet', [SOLANA_CHAIN_ID]: 'solana' }),
    }),
  },
}));
vi.mock('@/handlers/assets', () => ({ isNativeAsset: (address: string) => address === NATIVE_SOL_ADDRESS || address === 'eth' }));
vi.mock('@/handlers/web3', () => ({ isTestnetChain: () => state.testnet }));
vi.mock('@/helpers/strings', () => ({ containsEmoji: () => false }));
vi.mock('@/state/assets/userAssets', () => ({
  useUserAssetsStore: Object.assign(
    (select: (value: { getChainsWithBalance: () => number[] }) => unknown) => select({ getChainsWithBalance: () => state.evmChains }),
    {
      getState: () => ({ userAssets: new Map() }),
    }
  ),
}));
vi.mock('@/features/solana/data/solanaWalletBalanceStore', async () => ({
  useSolanaWalletBalance: (await import('@storesjs/stores')).createBaseStore<string | undefined>(() => undefined),
}));
vi.mock('@/theme/ThemeContext', () => ({ useTheme: () => ({ colors: { swapPurple: '#9945ff' } }) }));
vi.mock('../context/ExpandedAssetSheetContext', () => ({
  ExpandedAssetSheetContextProvider: ({ children }: React.PropsWithChildren) => children,
  useExpandedAssetSheetContext: () => ({
    basicAsset: state.asset,
    accountAsset: state.owned ? state.asset : undefined,
    isOwnedAsset: state.owned,
    stockPerpSymbol: state.stockPerpSymbol,
    accentColors: { color: '#9945ff', background: '#000000' },
  }),
}));
vi.mock('./sections', () => ({
  AboutPlacement: {},
  AboutSection: () => null,
  BalanceSection: () => null,
  ChartSection: () => null,
  ClaimSection: () => null,
  DetailsSection: () => null,
  HistorySection: () => null,
  MarketStatsSection: () => null,
}));
vi.mock('./sections/CompanyDescriptionSection', () => ({ CompanyDescriptionSection: () => null }));
vi.mock('./sections/PerpSection', () => ({ PerpSection: () => null }));
vi.mock('./sections/NameAndLogoSection', () => ({ NameAndLogoSection: () => null }));
vi.mock('./sections/TokenDetailsSection', () => ({ TokenDetailsSection: () => null }));
vi.mock('./sections/TopHoldersSection', () => ({ TopHoldersSection: () => null }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const solanaBalance = useSolanaWalletBalance as unknown as ReturnType<typeof createBaseStore<string | undefined>>;
const SPL_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCaGvZaB1pPB263';
function asset(address: string, chainId: ChainId = SOLANA_CHAIN_ID): BasicAsset {
  return {
    address: address as BasicAsset['address'],
    chainId,
    uniqueId: `${address}_${chainId}` as BasicAsset['uniqueId'],
    name: 'Token',
    symbol: 'TOKEN',
    decimals: 9,
    network: 'solana',
    iconUrl: '',
    networks: {},
    colors: { primary: '#9945ff' },
    price: { value: 100, relativeChange24h: null },
    transferable: true,
    isNativeAsset: address === NATIVE_SOL_ADDRESS,
    creationDate: null,
  };
}
function render() {
  state.buttons.clear();
  act(() => renderer.render(<ExpandedAssetSheet />, 148, undefined, undefined));
}
function press(button: string) {
  expect(state.buttons.has(button)).toBe(true);
  act(() => state.buttons.get(button)?.());
}
beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(state, {
    asset: asset(NATIVE_SOL_ADDRESS),
    owned: true,
    evmChains: [],
    swapEnabled: true,
    supported: true,
    testnet: false,
    contentPadding: 0,
    stockPerpSymbol: undefined,
  });
  solanaBalance.setState('100');
});
afterEach(() => act(() => renderer.unmountComponentAtNode(148)));

it.each([NATIVE_SOL_ADDRESS, WRAPPED_SOL_ADDRESS, SPL_MINT])('opens Buy and Sell with the exact Solana token %s', address => {
  state.asset = asset(address);
  render();
  expect([...state.buttons.keys()]).toEqual(['buy', 'sell']);
  expect(state.send).not.toHaveBeenCalled();
  expect(state.buyEth).not.toHaveBeenCalled();
  expect(state.contentPadding).toBe(SHEET_FOOTER_HEIGHT + 20);
  press('buy');
  expect(navigateToSwaps).toHaveBeenLastCalledWith({
    outputAsset: expect.objectContaining({
      address,
      chainId: SOLANA_CHAIN_ID,
      uniqueId: `${address}_${SOLANA_CHAIN_ID}`,
      isNativeAsset: address === NATIVE_SOL_ADDRESS,
    }),
  });
  press('sell');
  expect(navigateToSwaps).toHaveBeenLastCalledWith({
    inputAsset: expect.objectContaining({ address, chainId: SOLANA_CHAIN_ID, uniqueId: `${address}_${SOLANA_CHAIN_ID}` }),
  });
});

it('keeps EVM Buy, Sell and Send and follows the selected token', () => {
  render();
  state.asset = asset('eth', ChainId.mainnet);
  state.evmChains = [ChainId.mainnet];
  render();
  expect([...state.buttons.keys()]).toEqual(['buy', 'sell']);
  expect(state.send).toHaveBeenCalled();
  press('sell');
  expect(navigateToSwaps).toHaveBeenLastCalledWith({ inputAsset: expect.objectContaining({ address: 'eth', chainId: ChainId.mainnet }) });
});

it.each([SOLANA_CHAIN_ID, ChainId.mainnet])(
  'offers Buy for an unowned token on %s using Solana funds and reacts when funds disappear',
  chainId => {
    state.asset = asset(chainId === SOLANA_CHAIN_ID ? SPL_MINT : 'eth', chainId);
    state.owned = false;
    render();
    expect([...state.buttons.keys()]).toEqual(['buy']);
    expect(state.buyEth).not.toHaveBeenCalled();
    act(() => solanaBalance.setState('0'));
    expect(state.buyEth).toHaveBeenCalled();
    render();
    expect([...state.buttons.keys()]).toEqual([]);
    act(() => solanaBalance.setState(undefined));
    render();
    expect([...state.buttons.keys()]).toEqual([]);
    act(() => solanaBalance.setState('100'));
    expect(state.buttons.has('buy')).toBe(true);
  }
);

it.each(['swapEnabled', 'supported', 'testnet'] as const)('preserves the %s trading gate', gate => {
  state[gate] = gate === 'testnet';
  render();
  expect([...state.buttons.keys()]).toEqual([]);
  expect(state.send).not.toHaveBeenCalled();
});

it('preserves Trade Perp for unowned stocks alongside the Solana trading footer', () => {
  state.asset = asset('eth', ChainId.mainnet);
  state.owned = false;
  state.stockPerpSymbol = 'xyz:TSLA';
  render();
  expect([...state.buttons.keys()]).toEqual(['buy', 'trade-perp']);
  expect(state.send).not.toHaveBeenCalled();
  expect(state.buyEth).not.toHaveBeenCalled();

  state.asset = asset(SPL_MINT);
  state.stockPerpSymbol = undefined;
  render();
  expect([...state.buttons.keys()]).toEqual(['buy']);
  expect(state.send).not.toHaveBeenCalled();
});
