import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { TransactionStatus, type MinedTransaction } from '@/entities/transactions';
import { getStagingCashTransactionByHash, shouldFetchStagingCashTransaction } from '@/features/cash/utils/getStagingCashTransactionByHash';
import { ChainId } from '@/features/network/types/backendNetworks';
import { RainbowFetchClient, RainbowFetchError } from '@/framework/data/http/rainbowFetch';
import { getPlatformClient } from '@/resources/platform/client';

import { fetchRawTransaction } from './transaction';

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
  userAssetsStoreManager: vi.fn(),
}));

vi.mock('@/state/wallets/walletsStore', () => ({
  useAccountAddress: vi.fn(),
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
