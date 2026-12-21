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

type ColorAsset = {
  assetId: string;
  chainId: typeof SOLANA_CHAIN_ID;
  address?: string;
  colors?: { primary?: string; fallback?: string };
  icon_url?: string;
  price?: number;
};
const evm = createBaseStore(() => ({
  assets: {} as Record<string, ParsedSearchAsset>,
  getUserAsset: (id: string) => evm.getState().assets[id],
  getLegacyUserAsset: (id: string) => {
    const asset = evm.getState().assets[id];
    return asset && parsedSearchAssetToParsedAddressAsset(asset);
  },
}));
const solana = createBaseStore(() => ({ data: undefined as { balances: Map<string, ColorAsset> } | undefined }));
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
  userAssetsActions: { getLegacyUserAsset: (id: string) => evm.getState().getLegacyUserAsset(id) },
}));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({
  useSolanaWalletBalances: Object.assign(
    (selector: (state: ReturnType<typeof solana.getState>) => unknown, equality: (a: unknown, b: unknown) => boolean) =>
      solana(selector, equality),
    { getState: () => solana.getState() }
  ),
  selectSolanaBalance: (state: ReturnType<typeof solana.getState>, id: string) => state.data?.balances.get(id),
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
const solId = `${mint}_${SOLANA_CHAIN_ID}`;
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
let renders = 0;
function Probe({ asset, fallback }: { asset: Parameters<typeof useColorForAsset>[0]; fallback?: string }) {
  latest = useColorForAsset(asset, fallback);
  renders += 1;
  return null;
}
function render(asset: Parameters<typeof useColorForAsset>[0], fallback?: string) {
  act(() => renderer.render(<Probe asset={asset} fallback={fallback} />, 122, undefined, undefined));
}
async function update(fn: () => void) {
  await act(async () => {
    fn();
    await new Promise(resolve => {
      setTimeout(resolve, 10);
    });
  });
}
const key = (address = mint, chainId = SOLANA_CHAIN_ID, currency: NativeCurrencyKey = NativeCurrencyKeys.USD) =>
  externalTokenQueryKey({ address, chainId, currency });
beforeEach(() => {
  queryClient.clear();
  evm.setState({ assets: {} });
  solana.setState({ data: undefined });
  manager.setState({ currency: NativeCurrencyKeys.USD });
  mocks.imageColor.mockReset();
  renders = 0;
});
afterEach(() => {
  act(() => renderer.unmountComponentAtNode(122));
  queryClient.clear();
});

it('reads Solana holdings on render without subscribing to their color changes', async () => {
  solana.setState({
    data: {
      balances: new Map([
        [solId, { assetId: 'solana:mainnet/token:' + mint, chainId: SOLANA_CHAIN_ID, address: mint, colors: { primary: '#123456' } }],
      ]),
    },
  });
  render({ uniqueId: solId });
  expect(latest).toBe('#123456');
  const count = renders;
  await update(() =>
    solana.setState({
      data: {
        balances: new Map([
          [solId, { assetId: 'solana:mainnet/token:' + mint, chainId: SOLANA_CHAIN_ID, address: mint, colors: { primary: '#abcdef' } }],
        ]),
      },
    })
  );
  expect(renders).toBe(count);
  expect(latest).toBe('#123456');
  render({ uniqueId: solId });
  expect(latest).toBe('#abcdef');
});

it('preserves caller > holding > external precedence and ignores price-only changes', async () => {
  queryClient.setQueryData(key(evmAddress.toLowerCase(), 1), { colors: { primary: '#123456' } });
  render({ uniqueId: `${evmAddress}_1` });
  expect(latest).toBe('#123456');
  const beforeUpdate = renders;
  await update(() =>
    evm.setState({ assets: { [evmId]: evmHolding({ colors: { primary: '#abcdef' }, icon_url: 'https://example.com/holding.png' }) } })
  );
  expect(renders).toBe(beforeUpdate);
  render({ uniqueId: evmId });
  expect(latest).toBe('#abcdef');
  expect(mocks.imageColor).toHaveBeenLastCalledWith('https://example.com/holding.png');
  const count = renders;
  await update(() =>
    evm.setState({
      assets: {
        [evmId]: evmHolding({ colors: { primary: '#abcdef' }, price: { value: 20 } }),
        unrelated: evmHolding({ colors: { primary: '#654321' } }),
      },
    })
  );
  expect(renders).toBe(count);
  render({ uniqueId: evmId, colors: { primary: '#fedcba' } });
  expect(latest).toBe('#fedcba');
  queryClient.setQueryData(key(evmAddress.toLowerCase(), 137), { colors: { primary: '#654321' } });
  render({ uniqueId: `${evmAddress}_POLYGON` });
  expect(latest).toBe('#654321');
});

it('reads current external metadata and currency on render without observers or fetching', async () => {
  const fetch = vi.fn();
  queryClient.setQueryDefaults(key(), { queryFn: fetch });
  render({ uniqueId: solId });
  const beforeCacheUpdate = renders;
  await update(() => queryClient.setQueryData(key(), { colors: { primary: '#123456' } }));
  expect(renders).toBe(beforeCacheUpdate);
  expect(queryClient.getQueryCache().find(key())?.getObserversCount()).toBe(0);
  render({ uniqueId: solId });
  expect(latest).toBe('#123456');
  const count = renders;
  await update(() => queryClient.setQueryData(key(), { colors: { primary: '#123456' }, price: 30 }));
  expect(renders).toBe(count);
  queryClient.setQueryData(key(mint, SOLANA_CHAIN_ID, NativeCurrencyKeys.EUR), { colors: { primary: '#abcdef' } });
  await update(() => manager.setState({ currency: NativeCurrencyKeys.EUR }));
  expect(renders).toBe(count);
  render({ uniqueId: solId });
  expect(latest).toBe('#abcdef');
  await update(() => queryClient.invalidateQueries(key()));
  expect(fetch).not.toHaveBeenCalled();
});

it('clears previous selection/account data and restores matching cache on return', async () => {
  solana.setState({
    data: {
      balances: new Map([[solId, { assetId: 'solana:mainnet/token:' + mint, chainId: SOLANA_CHAIN_ID, colors: { primary: '#123456' } }]]),
    },
  });
  render({ uniqueId: solId }, '#999999');
  expect(latest).toBe('#123456');
  await update(() => solana.setState({ data: undefined }));
  render({ uniqueId: solId }, '#999999');
  expect(latest).toBe('#999999');
  await update(() =>
    solana.setState({
      data: {
        balances: new Map([[solId, { assetId: 'solana:mainnet/token:' + mint, chainId: SOLANA_CHAIN_ID, colors: { primary: '#abcdef' } }]]),
      },
    })
  );
  render({ uniqueId: solId });
  expect(latest).toBe('#abcdef');
  render({ uniqueId: evmId }, '#999999');
  expect(latest).toBe('#999999');
  render({ uniqueId: solId });
  expect(latest).toBe('#abcdef');
});

it('preserves canonical Solana ID casing and currency-scoped external keys', async () => {
  queryClient.setQueryData(key(), { colors: { primary: '#123456' }, icon_url: 'https://example.com/sol.png' });
  render({ uniqueId: solId });
  expect(latest).toBe('#123456');
  expect(mocks.imageColor).toHaveBeenLastCalledWith('https://example.com/sol.png');
  render({ uniqueId: solId.toLowerCase() }, '#999999');
  expect(latest).toBe('#999999');
  render({ uniqueId: solId });
  await update(() => manager.setState({ currency: NativeCurrencyKeys.EUR }));
  render({ uniqueId: solId });
  expect(latest).not.toBe('#123456');
});

it('keeps missing holding colors from falling through to external metadata', () => {
  queryClient.setQueryData(key(evmAddress.toLowerCase(), 1), { colors: { primary: '#123456' } });
  evm.setState({ assets: { [evmId]: evmHolding() } });
  render({ uniqueId: evmId }, '#999999');
  expect(latest).toBe('#999999');
});

it('preserves image priority, holding fallback colors on both networks, and native ETH priority', () => {
  evm.setState({ assets: { [evmId]: evmHolding({ colors: { fallback: '#abcdef' } }) } });
  mocks.imageColor.mockReturnValue('#123456');
  render({ uniqueId: evmId }, '#654321');
  expect(latest).toBe('#123456');
  mocks.imageColor.mockReturnValue(undefined);
  render({ uniqueId: evmId }, '#654321');
  expect(latest).toBe('#abcdef');
  solana.setState({
    data: {
      balances: new Map([
        [solId, { assetId: 'solana:mainnet/token:' + mint, chainId: SOLANA_CHAIN_ID, colors: { primary: '', fallback: '#abcdef' } }],
      ]),
    },
  });
  render({ uniqueId: solId }, '#654321');
  expect(latest).toBe('#abcdef');
  render({ uniqueId: 'eth_1', colors: { primary: '#fedcba' } });
  expect(latest).toBe('#000000');
  mocks.imageColor.mockReturnValue('#123456');
  render({ uniqueId: solId, iconUrl: 'https://example.com/spl.png' });
  expect(mocks.imageColor).toHaveBeenLastCalledWith('https://example.com/spl.png');
  expect(latest).toBe('#123456');
});

it.each([
  { uniqueId: evmId, expected: '#111111' },
  { uniqueId: solId, expected: '#777777' },
])('derives a deterministic fallback from $uniqueId without cached metadata', ({ uniqueId, expected }) => {
  render({ uniqueId });
  expect(latest).toBe(expected);
});

it.each(['mainnet_address', 'mainnetAddress'] as const)('retains the mainnet fallback across deployments using %s', field => {
  const baseId = '0x0000000000000000000000000000000000000001_8453';
  render({ uniqueId: baseId });
  expect(latest).toBe('#222222');
  for (const uniqueId of [evmId, baseId, solId]) {
    render({ uniqueId, [field]: evmAddress });
    expect(latest).toBe('#111111');
  }
  render({ uniqueId: baseId, [field]: evmAddress, colors: { primary: '#fedcba' } });
  expect(latest).toBe('#fedcba');
});

it('returns to the no-asset fallback after a token is cleared', () => {
  render({ uniqueId: solId, colors: { primary: '#123456' } });
  expect(latest).toBe('#123456');
  render(undefined, '#abcdef');
  expect(latest).toBe('#abcdef');
  render(undefined);
  expect(latest).toBe('#999999');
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
