import React, { act } from 'react';

import { type createBaseStore } from '@storesjs/stores';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type NativeCurrencyKey } from '@/features/currency/types';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { toParsedSolanaAsset } from '@/features/solana/core/parsedAsset';
import { useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { metadataClient } from '@/graphql';
import { usePriceChart } from '@/hooks/charts/useChartInfo';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';

import { ExpandedAssetSheetContextProvider, useExpandedAssetSheetContext } from './ExpandedAssetSheetContext';

vi.mock('react-native-reanimated', () => ({ useSharedValue: (value: unknown) => ({ value }) }));
vi.mock('@/__swaps__/utils/swaps', () => ({ extractColorValueForColors: () => ({ textColor: { dark: '#ffffff', light: '#000000' } }) }));
vi.mock('@/design-system', () => ({ useColorMode: () => ({ isDarkMode: false }) }));
vi.mock('@/design-system/utils/opacity', () => ({ opacity: (color: string) => color }));
vi.mock('@/theme/ThemeContext', () => {
  const theme = { colors: { blueGreyDark: '#888888', white: '#ffffff' } };
  return { useTheme: () => theme };
});
vi.mock('@/hooks/useColorForAsset', () => ({ default: () => '#888888' }));
vi.mock('@/hooks/useAccountAsset', () => ({ default: () => undefined }));
vi.mock('@/state/assets/userAssets', () => ({ useUserAssetsStore: {} }));
vi.mock('@/features/network/stores/backendNetworksStore', async () => ({
  useBackendNetworksStore: (await import('@storesjs/stores')).createBaseStore(() => ({
    getChainsName: () => ({ [SOLANA_CHAIN_ID]: 'solana' }),
    getChainsNativeAsset: () => ({ [SOLANA_CHAIN_ID]: { address: NATIVE_SOL_ADDRESS, decimals: 9 } }),
    getChainsLabel: () => ({}),
  })),
}));
vi.mock('@/screens/token-launcher/state/rainbowSuperTokenStore', () => ({ useSuperTokenStore: () => undefined }));
vi.mock('@/graphql', () => ({ metadataClient: { externalToken: vi.fn(), tokenMetadata: vi.fn(), priceChart: vi.fn() } }));
vi.mock('@/react-query', async () => {
  const { createQueryKey } = await import('@/react-query/createQueryKey');
  return { createQueryKey };
});
vi.mock('@/features/solana/data/solanaBalancesStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return {
    useSolanaWalletBalances: createBaseStore(() => ({ data: undefined as { balances: Map<string, SolanaBalance> } | undefined })),
    selectSolanaBalance: (state: { data?: { balances: Map<string, SolanaBalance> } }, id: string) => state.data?.balances.get(id),
  };
});
vi.mock('@/state/assets/userAssetsStoreManager', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { userAssetsStoreManager: createBaseStore(() => ({ currency: 'USD' as NativeCurrencyKey })) };
});

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const holdings = useSolanaWalletBalances as unknown as ReturnType<
  typeof createBaseStore<{ data?: { balances: Map<string, SolanaBalance> } }>
>;
const currency = userAssetsStoreManager as unknown as ReturnType<typeof createBaseStore<{ currency: NativeCurrencyKey }>>;
const address = NATIVE_SOL_ADDRESS;
const balance: SolanaBalance = {
  address,
  chainId: SOLANA_CHAIN_ID,
  isNativeAsset: true,
  assetId: `solana:mainnet/native:${address}`,
  uniqueId: `${address}_${SOLANA_CHAIN_ID}` as SolanaBalance['uniqueId'],
  name: 'Solana',
  symbol: 'SOL',
  decimals: 9,
  colors: { primary: '#9945FF', fallback: '#14F195', shadow: '#331155' },
  balance: { amount: '0.123456789', display: '' },
  native: { balance: { amount: '1', display: '$1.00' }, price: { amount: 100, display: '$100.00' } },
};
const routeAsset = toParsedSolanaAsset(balance);
const externalToken = {
  name: 'Solana',
  symbol: 'SOL',
  decimals: 9,
  iconUrl: '',
  networks: {},
  transferable: true,
  type: 'native',
  colors: { primary: '#888888' },
  price: { value: 110, relativeChange24h: 2 },
};
let client: QueryClient;
let current: ReturnType<typeof useExpandedAssetSheetContext>;
let renders: number;
let chart: ReturnType<typeof usePriceChart>;

function Consumer() {
  const nativeCurrency = currency(state => state.currency);
  chart = usePriceChart({ address, chainId: routeAsset.chainId, currency: nativeCurrency, timespan: 'day' });
  current = useExpandedAssetSheetContext();
  renders += 1;
  return null;
}
function render() {
  act(() => {
    renderer.render(
      <QueryClientProvider client={client}>
        <ExpandedAssetSheetContextProvider
          asset={routeAsset}
          address={address}
          chainId={routeAsset.chainId}
          hideClaimSection={false}
          stockPerpSymbol={undefined}
        >
          <Consumer />
        </ExpandedAssetSheetContextProvider>
      </QueryClientProvider>,
      104,
      undefined,
      undefined
    );
  });
}
function setBalance(value: SolanaBalance | undefined) {
  act(() => {
    holdings.setState({ data: value ? { balances: new Map([[value.uniqueId, value]]) } : undefined });
  });
}
async function settle() {
  await act(async () => {
    await new Promise(resolve => {
      setTimeout(resolve, 20);
    });
  });
}

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, cacheTime: Infinity } },
    logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
  });
  vi.mocked(metadataClient.externalToken)
    .mockReset()
    .mockResolvedValue({ token: externalToken } as never);
  vi.mocked(metadataClient.tokenMetadata)
    .mockReset()
    .mockResolvedValue({
      token: { description: 'Solana description', marketCap: 1000, links: { homepage: { url: 'https://solana.com' } } },
    } as never);
  vi.mocked(metadataClient.priceChart)
    .mockReset()
    .mockImplementation(
      async ({ currency }) =>
        ({
          token: {
            priceCharts: {
              day: {
                points: [
                  [1, currency === 'USD' ? 100 : 90],
                  [2, currency === 'USD' ? 110 : 99],
                ],
              },
            },
          },
        }) as never
    );
  currency.setState({ currency: 'USD' });
  setBalance(balance);
  renders = 0;
});
afterEach(() => {
  act(() => renderer.unmountComponentAtNode(104));
  client.clear();
});

it('opens from the holding immediately and keeps native SOL identity when metadata arrives', async () => {
  render();
  expect(current.accountAsset?.balance?.amount).toBe('0.123456789');
  expect(current.accountAsset?.colors).toEqual(balance.colors);
  expect(current.basicAsset.colors).toEqual(balance.colors);
  expect(current.basicAsset.price.value).toBe(100);
  expect(current.accountAsset?.native?.price).toEqual({ amount: '100', display: '$100.00' });
  expect(current.basicAsset.price.relativeChange24h).toBe(0);
  expect(current.accountAsset?.native?.change).toBeUndefined();
  await settle();
  expect(current.basicAsset.price.value).toBe(110);
  expect(current.basicAsset.colors.primary).toBe(externalToken.colors.primary);
  expect(current.basicAsset.isNativeAsset).toBe(true);
  expect(current.assetMetadata?.description).toBe('Solana description');
  expect(chart.data).toEqual([
    { x: 1, y: 100 },
    { x: 2, y: 110 },
  ]);
  expect(metadataClient.externalToken).toHaveBeenCalledWith(
    { address, chainId: SOLANA_CHAIN_ID, currency: 'USD' },
    { abortController: undefined }
  );
});

it('updates only the viewed holding and clears ownership when the account has no matching snapshot', async () => {
  render();
  await settle();
  const before = renders;
  act(() => {
    holdings.setState({
      data: {
        balances: new Map([
          [balance.uniqueId, structuredClone(balance)],
          ['unrelated', { ...balance, balance: { amount: '5', display: '' } }],
        ]),
      },
    });
  });
  expect(renders).toBe(before);
  setBalance({ ...balance, balance: { amount: '2', display: '' }, native: { balance: { amount: '200', display: '' } } });
  expect(current.accountAsset?.balance?.amount).toBe('2');
  setBalance({ ...balance, native: { ...balance.native, price: { amount: 120, display: '$120.00' } } });
  expect(current.accountAsset?.native?.price).toEqual({ amount: '120', display: '$120.00' });
  setBalance(undefined);
  expect(current.isOwnedAsset).toBe(false);
  expect(current.accountAsset).toBeUndefined();
  setBalance(balance);
  expect(current.accountAsset?.balance?.amount).toBe(balance.balance.amount);
});

it('isolates currency queries and restores cached USD data while its refresh is pending', async () => {
  render();
  await settle();
  vi.mocked(metadataClient.externalToken).mockImplementation(() => new Promise(() => {}));
  vi.mocked(metadataClient.tokenMetadata).mockImplementation(() => new Promise(() => {}));
  act(() => {
    holdings.setState({ data: undefined });
    currency.setState({ currency: 'EUR' });
  });
  await settle();
  expect(current.basicAsset.price.value).toBeNull();
  expect(current.assetMetadata).toBeUndefined();
  expect(current.isOwnedAsset).toBe(false);
  expect(chart.data).toEqual([
    { x: 1, y: 90 },
    { x: 2, y: 99 },
  ]);
  expect(metadataClient.tokenMetadata).toHaveBeenLastCalledWith({ address, chainId: SOLANA_CHAIN_ID, currency: 'EUR' });
  setBalance({ ...balance, native: { balance: { amount: '0.9', display: '€0.90' }, price: { amount: 90, display: '€90.00' } } });
  expect(current.accountAsset?.native?.price).toEqual({ amount: '90', display: '€90.00' });
  expect(current.basicAsset.price.value).toBe(90);
  act(() => {
    currency.setState({ currency: 'USD' });
    holdings.setState({ data: { balances: new Map([[balance.uniqueId, balance]]) } });
  });
  await settle();
  expect(current.basicAsset.price.value).toBe(110);
  expect(current.assetMetadata?.marketCap).toBe(1000);
  expect(chart.data).toEqual([
    { x: 1, y: 100 },
    { x: 2, y: 110 },
  ]);
  expect(current.accountAsset?.balance?.amount).toBe(balance.balance.amount);
});

it('keeps matching cached metadata after failed refreshes and replaces it on successful empty responses', async () => {
  render();
  await settle();
  vi.mocked(metadataClient.externalToken).mockRejectedValue(new Error('offline'));
  vi.mocked(metadataClient.tokenMetadata).mockRejectedValue(new Error('offline'));
  await act(async () => {
    await client.refetchQueries();
  });
  await settle();
  expect(current.basicAsset.price.value).toBe(110);
  expect(current.assetMetadata?.description).toBe('Solana description');
  vi.mocked(metadataClient.externalToken).mockResolvedValue({ token: null });
  vi.mocked(metadataClient.tokenMetadata).mockResolvedValue({ token: null });
  await act(async () => {
    await client.refetchQueries();
  });
  await settle();
  expect(current.assetMetadata).toBeNull();
  expect(current.basicAsset.price.value).toBe(100);
  expect(current.accountAsset?.native?.price).toEqual({ amount: '100', display: '$100.00' });
  expect(current.basicAsset.price.relativeChange24h).toBe(0);
  expect(current.accountAsset?.native?.change).toBeUndefined();
  expect(current.isOwnedAsset).toBe(true);
});
