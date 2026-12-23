import React, { act } from 'react';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type ParsedSearchAsset } from '@/__swaps__/types/assets';
import { NativeCurrencyKeys, type NativeCurrencyKey } from '@/features/currency/types';
import { useTokenMarketDisplay } from '@/features/discover/components/markets/hooks/useTokenMarketDisplay';
import { type TokenPlacementItem } from '@/features/placements/stores/derived/tokensPlacementStore';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { queryClient } from '@/react-query';
import { externalTokenQueryKey } from '@/resources/assets/externalAssetsQuery';
import { parsedSearchAssetToParsedAddressAsset } from '@/state/assets/utils';

import useColorForAsset from './useColorForAsset';

const evm = createBaseStore(() => ({
  assets: {} as Record<string, ParsedSearchAsset>,
  getUserAsset: (id: string) => evm.getState().assets[id],
  getLegacyUserAsset: (id: string) => {
    const asset = evm.getState().assets[id];
    return asset && parsedSearchAssetToParsedAddressAsset(asset);
  },
}));
const manager = createBaseStore<{ currency: NativeCurrencyKey }>(() => ({ currency: NativeCurrencyKeys.USD }));
const mocks = vi.hoisted(() => ({
  imageColor: vi.fn(),
  colors: {
    isColorDark: () => false,
    brighten: (color: string) => color,
    blueGreyDark: '#999999',
    avatarBackgrounds: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777'],
    dark: '#000000',
  },
}));
vi.mock('@/theme/ThemeContext', () => ({ useTheme: () => ({ isDarkMode: true, colors: mocks.colors }) }));
vi.mock('../styles/colors', () => ({ lightModeThemeColors: { dark: '#000000' } }));
vi.mock('./usePersistentDominantColorFromImage', () => ({ usePersistentDominantColorFromImage: mocks.imageColor }));
vi.mock('@/state/assets/userAssets', () => ({
  useUserAssetsStore: Object.assign(
    (selector: (state: ReturnType<typeof evm.getState>) => unknown, equality: (a: unknown, b: unknown) => boolean) =>
      evm(selector, equality),
    { getState: () => evm.getState() }
  ),
  userAssetsActions: {
    getUserAsset: (id: string) => evm.getState().getUserAsset(id),
    getLegacyUserAsset: (id: string) => evm.getState().getLegacyUserAsset(id),
  },
}));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({
  userAssetsStoreManager: Object.assign((selector: (state: ReturnType<typeof manager.getState>) => unknown) => manager(selector), {
    getState: () => manager.getState(),
  }),
}));
vi.mock('@/state/wallets/walletsStore', () => ({ getAccountAddress: vi.fn() }));
vi.mock('@/handlers/assets', () => ({ isNativeAsset: vi.fn(), getOnchainAssetBalance: vi.fn() }));
vi.mock('@/handlers/web3', () => ({ getProvider: vi.fn(), isTestnetChain: vi.fn(), toHex: vi.fn() }));
vi.mock('@/utils/openInBrowser', () => ({ openInBrowser: vi.fn() }));
vi.mock('@/features/network/utils/blockExplorer', () => ({
  getBlockExplorer: vi.fn(),
  openAddressInBlockExplorer: vi.fn(),
  openTokenInBlockExplorer: vi.fn(),
}));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      getChainsIdByName: () => ({ mainnet: 1, polygon: 137, solana: SOLANA_CHAIN_ID }),
      getChainsName: () => ({ 1: 'mainnet' }),
    }),
  },
}));
vi.mock('@/graphql', () => ({ metadataClient: {} }));

vi.mock('@/features/charts/stores/tokenLineChartsStore', () => ({
  buildTokenLineChartId: ({ address, chainId }: { address: string; chainId: number }) => `${address}_${chainId}`,
  useTokenLineChartsStore: {},
}));

const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const evmAddress = '0xAbCd000000000000000000000000000000000000';
const evmId = `${evmAddress.toLowerCase()}_1`;
function evmHolding(overrides: Partial<ParsedSearchAsset> = {}): ParsedSearchAsset {
  return {
    address: evmAddress,
    chainId: 1,
    chainName: 'mainnet',
    uniqueId: evmId,
    name: 'Token',
    symbol: 'TKN',
    decimals: 18,
    highLiquidity: true,
    isNativeAsset: false,
    isRainbowCurated: false,
    isVerified: true,
    networks: {},
    balance: { amount: '1', display: '1 TKN' },
    native: { balance: { amount: '1', display: '$1' } },
    ...overrides,
  };
}

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
let latest: string;
function Probe({ asset, fallback }: { asset: Parameters<typeof useColorForAsset>[0]; fallback?: string }) {
  latest = useColorForAsset(asset, fallback);
  return null;
}
function render(asset: Parameters<typeof useColorForAsset>[0], fallback?: string) {
  act(() => renderer.render(<Probe asset={asset} fallback={fallback} />, 122, undefined, undefined));
}
const key = (address = mint, chainId = SOLANA_CHAIN_ID, currency: NativeCurrencyKey = NativeCurrencyKeys.USD) =>
  externalTokenQueryKey({ address, chainId, currency });
beforeEach(() => {
  queryClient.clear();
  evm.setState({ assets: {} });
  manager.setState({ currency: NativeCurrencyKeys.USD });
  mocks.imageColor.mockReset();
});
afterEach(() => {
  act(() => renderer.unmountComponentAtNode(122));
  queryClient.clear();
});

it('keeps missing holding colors from falling through to external metadata', () => {
  queryClient.setQueryData(key(evmAddress.toLowerCase(), 1), { colors: { primary: '#123456' } });
  evm.setState({ assets: { [evmId]: evmHolding() } });
  render({ uniqueId: evmId }, '#999999');
  expect(latest).toBe('#999999');
});

it('preserves image priority, EVM holding fallback colors, and native ETH priority', () => {
  evm.setState({ assets: { [evmId]: evmHolding({ colors: { primary: '', fallback: '#abcdef' } }) } });
  mocks.imageColor.mockReturnValue('#123456');
  render({ uniqueId: evmId }, '#654321');
  expect(latest).toBe('#123456');
  mocks.imageColor.mockReturnValue(undefined);
  render({ uniqueId: evmId }, '#654321');
  expect(latest).toBe('#abcdef');
  render({ address: 'eth', colors: { primary: '#fedcba' } });
  expect(latest).toBe('#000000');
});

function MarketProbe({ item }: { item: TokenPlacementItem }) {
  latest = useTokenMarketDisplay({ item, nativeCurrency: NativeCurrencyKeys.USD }).accentColor;
  return null;
}

it('uses the holding color for a Discover card with a checksummed address', () => {
  evm.setState({ assets: { [evmId]: evmHolding({ colors: { primary: '', fallback: '#abcdef' } }) } });
  const item: TokenPlacementItem = {
    id: 'token',
    asset: {
      address: evmAddress,
      chainId: 1,
      name: 'Token',
      symbol: 'TKN',
      decimals: 18,
      type: 'token',
      colors: { primary: '', fallback: '' },
      networks: {},
      price: { value: 1, relativeChange24h: 0 },
      transferable: true,
      isNativeAsset: false,
      native: { change: '0', price: { amount: '1', display: '$1' } },
    },
  };
  act(() => renderer.render(<MarketProbe item={item} />, 122, undefined, undefined));
  expect(latest).toBe('#abcdef');
});
