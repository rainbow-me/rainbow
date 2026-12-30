import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { TransactionStatus, type MinedTransaction } from '@/entities/transactions';
import { getStagingCashTransactionByHash, shouldFetchStagingCashTransaction } from '@/features/cash/utils/getStagingCashTransactionByHash';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { RainbowFetchClient, RainbowFetchError } from '@/framework/data/http/rainbowFetch';
import { queryClient } from '@/react-query';
import { getPlatformClient } from '@/resources/platform/client';

import { consolidatedTransactionsQueryKey, useConsolidatedTransactions } from './consolidatedTransactions';
import { fetchRawTransaction, useBackendTransaction } from './transaction';

vi.mock('@tanstack/react-query', async () => ({
  ...(await vi.importActual('@tanstack/react-query')),
  useQuery: vi.fn(),
  useInfiniteQuery: vi.fn(),
}));

vi.mock('@/env', () => ({
  IS_TEST: false,
  IS_DEV: false,
  IS_PROD: false,
  IS_STORE_INSTALL: false,
  RPC_PROXY_API_KEY: undefined,
  RPC_PROXY_BASE_URL: undefined,
}));

vi.mock('@/features/config/stores/experimentalConfigStore', () => ({
  getExperimentalFlag: vi.fn(() => false),
}));

vi.mock('@/features/cash/utils/getStagingCashTransactionByHash', () => ({
  getStagingCashTransactionByHash: vi.fn(),
  shouldFetchStagingCashTransaction: vi.fn(() => false),
}));

vi.mock('@/features/cash/utils/mockCashTransactionByHash', () => ({
  getMockCashTransactionByHash: vi.fn(),
}));

vi.mock('@/parsers/transactions', () => ({
  parseTransaction: vi.fn(),
}));

vi.mock('@/resources/platform/client', () => ({
  getPlatformClient: vi.fn(),
}));

vi.mock('@/state/assets/userAssetsStoreManager', () => ({
  userAssetsStoreManager: vi.fn(() => 'ETH'),
}));

vi.mock('@/state/wallets/walletsStore', () => ({
  useAccountAddress: vi.fn(() => '0x123'),
}));

const mockGetPlatformClient = vi.mocked(getPlatformClient);

describe('fetchRawTransaction', () => {
  let getSpy: MockInstance<RainbowFetchClient['get']>;

  beforeEach(() => {
    vi.clearAllMocks();
    const client = new RainbowFetchClient();
    getSpy = vi.spyOn(client, 'get');
    mockGetPlatformClient.mockReturnValue(client);
  });

  it('returns null when the transaction has not been indexed', async () => {
    getSpy.mockImplementation(async () => {
      throw buildFetchError(404);
    });

    await expect(fetchTransaction()).resolves.toBeNull();
  });

  it.each([401, 403, 408, 429, 500])('preserves HTTP %s failures for the polling owner', async status => {
    const error = buildFetchError(status);
    getSpy.mockImplementation(async () => {
      throw error;
    });

    await expect(fetchTransaction()).rejects.toBe(error);
  });

  it('routes staging cash purchase lookups through Base Sepolia instead of mainnet platform history', async () => {
    const resolved = { status: TransactionStatus.confirmed } as MinedTransaction;
    vi.mocked(shouldFetchStagingCashTransaction).mockReturnValueOnce(true);
    vi.mocked(getStagingCashTransactionByHash).mockResolvedValueOnce(resolved);

    await expect(
      fetchRawTransaction({
        address: '0x123',
        chainId: ChainId.base,
        currency: 'USD',
        hash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        originalType: 'purchase',
      })
    ).resolves.toBe(resolved);
    expect(getSpy).not.toHaveBeenCalled();
  });
});

function fetchTransaction() {
  return fetchRawTransaction({
    address: '0x123',
    chainId: 1,
    currency: 'ETH',
    hash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  });
}

function buildFetchError(status: number): RainbowFetchError {
  return new RainbowFetchError({
    message: `HTTP ${status}`,
    response: new Response(null, { status }),
  });
}

it('uses transaction-enabled mainnets for both history fetching and detail cache lookup', () => {
  const original = useBackendNetworksStore.getState().backendNetworks;
  const ethereum = original.find(network => network.id === '1');
  if (!ethereum) throw new Error('Missing Ethereum network fixture');
  useBackendNetworksStore.setState({
    backendNetworks: [
      { ...ethereum, enabledServices: { ...ethereum.enabledServices, addys: { ...ethereum.enabledServices.addys, transactions: false } } },
      { ...ethereum, id: '8453' },
      { ...ethereum, id: '11155111', testnet: true },
      ...original.filter(network => network.name === 'solana'),
    ],
  });
  const readCache = vi.spyOn(queryClient, 'getQueryData');
  try {
    const expectedKey = consolidatedTransactionsQueryKey({ address: '0x123', currency: 'ETH', chainIds: [8453] });
    useConsolidatedTransactions({ address: '0x123', currency: 'ETH' });
    expect(vi.mocked(useInfiniteQuery).mock.lastCall?.[0]).toEqual(expectedKey);

    useBackendTransaction({ hash: '0xabc', chainId: 8453, enabled: true });
    const options = vi.mocked(useQuery).mock.lastCall?.[2];
    if (typeof options?.initialData !== 'function') throw new Error('Missing history cache reader');
    options.initialData();
    expect(readCache).toHaveBeenCalledWith(expectedKey);
  } finally {
    readCache.mockRestore();
    useBackendNetworksStore.setState({ backendNetworks: original });
  }
});
