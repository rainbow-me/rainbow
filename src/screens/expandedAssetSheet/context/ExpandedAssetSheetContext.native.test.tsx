import React, { act } from 'react';

import { type createBaseStore } from '@storesjs/stores';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type NativeCurrencyKey } from '@/features/currency/types';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { solanaSheetAsset } from '@/features/solana/ui/solanaSheetAsset';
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
vi.mock('@/handlers/assets', () => ({ isNativeAsset: () => false }));
vi.mock('@/features/network/stores/backendNetworksStore', async () => ({
  useBackendNetworksStore: (await import('@storesjs/stores')).createBaseStore(() => ({
    getChainsName: () => ({}),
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
const address = 'So11111111111111111111111111111111111111111';
const balance: SolanaBalance = {
  assetId: `solana:mainnet/native:${address}`,
  uniqueId: `${address}_${SOLANA_CHAIN_ID}` as SolanaBalance['uniqueId'],
  name: 'Solana',
  symbol: 'SOL',
  decimals: 9,
  balance: { amount: '0.123456789', display: '' },
  native: { balance: { amount: '12.3456789', display: '' } },
  price: 100,
};
const routeAsset = solanaSheetAsset(balance, 'USD');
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
        <ExpandedAssetSheetContextProvider asset={routeAsset} address={address} chainId={routeAsset.chainId} hideClaimSection={false}>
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
  expect(current.basicAsset.price.value).toBe(100);
  expect(current.basicAsset.price.relativeChange24h).toBe(0);
  expect(current.accountAsset?.native?.change).toBeUndefined();
  await settle();
  expect(current.basicAsset.price.value).toBe(110);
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
  expect(current.basicAsset.price.relativeChange24h).toBe(0);
  expect(current.accountAsset?.native?.change).toBeUndefined();
  expect(current.isOwnedAsset).toBe(true);
});
