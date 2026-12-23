import { useQueries } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';

import networkFixture from '@/features/network/__fixtures__/networks.json';
import { useBackendNetworksStore, type BackendNetworksState } from '@/features/network/stores/backendNetworksStore';
import { ChainId, type BackendNetwork } from '@/features/network/types/backendNetworks';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { externalTokenQueryKey } from '@/resources/assets/externalAssetsQuery';

import { useFetchNativePrices } from './useGas';

vi.mock('@/env', () => ({ IS_TEST: false, IS_DEV: false, IS_PROD: false, RPC_PROXY_API_KEY: 'test' }));
vi.mock('@tanstack/react-query', async original => ({
  ...(await original<typeof import('@tanstack/react-query')>()),
  useQueries: vi.fn(),
}));
vi.mock('@/features/network/stores/backendNetworksStore', async original => {
  const real = await original<typeof import('@/features/network/stores/backendNetworksStore')>();
  return {
    ...real,
    useBackendNetworksStore: Object.assign(
      (select: (state: BackendNetworksState) => unknown) => select(real.useBackendNetworksStore.getState()),
      real.useBackendNetworksStore
    ),
  };
});
vi.mock('@/state/assets/userAssetsStoreManager', () => ({
  userAssetsStoreManager: (select: (state: { currency: string }) => unknown) => select({ currency: 'USD' }),
}));
vi.mock('@/features/gas/redux/gas', () => ({}));
vi.mock('react-redux', () => ({ useDispatch: vi.fn(), useSelector: vi.fn() }));
vi.mock('@/utils/ethereumUtils', () => ({ default: {} }));
vi.mock('@/navigation/RouteContext', () => ({ useRoute: vi.fn() }));

const SOLANA_NETWORK = networkFixture.networks.find(network => network.id === String(SOLANA_CHAIN_ID)) as BackendNetwork<
  typeof SOLANA_CHAIN_ID
>;
const initialNetworks = useBackendNetworksStore.getState().backendNetworks;
const ethereum = initialNetworks.find(network => network.id === String(ChainId.mainnet)) as BackendNetwork;
const polygon: BackendNetwork = {
  ...ethereum,
  id: String(ChainId.polygon),
  nativeAsset: { ...ethereum.nativeAsset, symbol: 'POL', address: '0x0000000000000000000000000000000000001010' },
};
const optimism = { ...ethereum, id: String(ChainId.optimism) };

afterEach(() => {
  useBackendNetworksStore.setState({ backendNetworks: initialNetworks });
  vi.clearAllMocks();
});

it('keeps EVM gas price queries unchanged when Solana metadata is added or removed', () => {
  const expectedKeys = [ethereum, polygon].map(network =>
    externalTokenQueryKey({ address: network.nativeAsset.address, chainId: Number(network.id), currency: 'USD' })
  );

  useBackendNetworksStore.setState({ backendNetworks: [ethereum, optimism, polygon] });
  useFetchNativePrices();
  expect(vi.mocked(useQueries).mock.lastCall?.[0].queries.map(query => query.queryKey)).toEqual(expectedKeys);

  useBackendNetworksStore.setState({ backendNetworks: [ethereum, optimism, polygon, SOLANA_NETWORK] });
  useFetchNativePrices();
  expect(vi.mocked(useQueries).mock.lastCall?.[0].queries.map(query => query.queryKey)).toEqual(expectedKeys);

  useBackendNetworksStore.setState({ backendNetworks: [ethereum, optimism, polygon] });
  useFetchNativePrices();
  expect(vi.mocked(useQueries).mock.lastCall?.[0].queries.map(query => query.queryKey)).toEqual(expectedKeys);
});
