import { createBaseStore } from '@storesjs/stores';
import { beforeEach, expect, it, vi } from 'vitest';

import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { getClaimables } from '@/resources/addys/claimables/query';
import { fetchUserAssets } from '@/state/assets/utils';
import { useAirdropsStore } from '@/state/claimables/airdropsStore';

import networkFixture from '../__fixtures__/networks.json';
import { useBackendNetworksStore } from '../stores/backendNetworksStore';
import { ChainId, type BackendNetwork } from '../types/backendNetworks';
import { type SupportedChainId } from '../types/supportedChainId';

const clients = vi.hoisted(() => ({ platformGet: vi.fn(), addysGet: vi.fn() }));
vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({ get: clients.platformGet }) }));
vi.mock('@/resources/addys/client', () => ({ getAddysHttpClient: () => ({ get: clients.addysGet }), isStaging: () => false }));
vi.mock('@/state/wallets/walletsStore', () => ({ useWalletsStore: createBaseStore(() => ({ accountAddress: '' })) }));
vi.mock('@/analytics', () => ({ analytics: { identify: vi.fn() } }));
vi.mock('@/handlers/imgix', () => ({}));
vi.mock('@/env', () => ({ IS_TEST: false, IS_DEV: false, IS_PROD: false, RPC_PROXY_API_KEY: 'test-key' }));
vi.mock('../constants/networks.json', () => import('../__fixtures__/networks.json'));

const address = '0x0000000000000000000000000000000000000001';
const networks = networkFixture.networks as BackendNetwork<SupportedChainId>[];

beforeEach(() => {
  vi.clearAllMocks();
  useBackendNetworksStore.setState({ backendNetworks: networks });
  useAirdropsStore.setState({ enabled: false, queryCache: {}, queryKey: '', airdrops: null });
  clients.platformGet.mockResolvedValue({ data: { result: {} } });
  clients.addysGet.mockResolvedValue({
    data: {
      metadata: { status: 'ok' },
      payload: { claimables: [] },
      pagination: { current_page: 1, next: null, page_size: 12, total_elements: 0, total_pages: 1 },
    },
  });
});

it('sends only EVM chain IDs in the balance request when the shared store includes Solana', async () => {
  expect(useBackendNetworksStore.getState().getSupportedChainIds()).toEqual([ChainId.mainnet, SOLANA_CHAIN_ID]);
  expect(await fetchUserAssets({ address, currency: 'USD', testnetMode: false }, null)).toEqual([]);
  expect(clients.platformGet).toHaveBeenCalledExactlyOnceWith(
    '/assets/GetAssetUpdates',
    expect.objectContaining({
      params: { address, currency: 'USD', chainIds: '1' },
    })
  );
});

it('sends only EVM chain IDs in the claimables request when the shared store includes Solana', async () => {
  await getClaimables({ address, currency: 'USD' });
  expect(clients.addysGet).toHaveBeenCalledExactlyOnceWith(
    `/1/${address}/claimables`,
    expect.objectContaining({ params: { currency: 'usd' } })
  );
});

it('sends only EVM chain IDs from the airdrops store when the shared store includes Solana', async () => {
  const data = await useAirdropsStore.getState().fetch({ address, currency: 'USD', page: 1, pageSize: 12 }, { force: true });
  expect(clients.addysGet).toHaveBeenCalledExactlyOnceWith(
    `/1/${address}/claimables/rainbow?currency=usd&page=1&page_size=12`,
    expect.any(Object)
  );
  expect(data?.claimables).toEqual([]);
});
