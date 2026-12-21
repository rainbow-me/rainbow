import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TransactionStatus } from '@/entities/transactions';
import { ChainId, ChainName } from '@/features/network/types/backendNetworks';
import { rainbowFetch } from '@/framework/data/http/rainbowFetch';

import { getStagingCashTransactionByHash, shouldFetchStagingCashTransaction } from './getStagingCashTransactionByHash';

let mockUsesStagingPlatform = true;

vi.mock('@/env', () => ({
  RPC_PROXY_API_KEY: 'test-key',
  RPC_PROXY_BASE_URL: 'https://rpc.rainbow.me/v1',
}));

vi.mock('@/framework/data/http/rainbowFetch', () => ({
  rainbowFetch: vi.fn(),
}));

vi.mock('../services/cashPlatformClient', () => ({
  get USES_STAGING_PLATFORM() {
    return mockUsesStagingPlatform;
  },
}));

const mockRainbowFetch = vi.mocked(rainbowFetch);
const HASH = '0xacc7159963cdd1e95bdd2131246d2f63d54b179071a73d61d4bdf2a2c624a345';
const ADDRESS = '0xFF6d25e7760eB3309067398be2e17128c63EfF3b';

describe('shouldFetchStagingCashTransaction', () => {
  beforeEach(() => {
    mockUsesStagingPlatform = true;
  });

  it('matches Base purchase lookups only when the staging cash platform is active', () => {
    expect(shouldFetchStagingCashTransaction({ chainId: ChainId.base, originalType: 'purchase' })).toBe(true);
    expect(shouldFetchStagingCashTransaction({ chainId: ChainId.mainnet, originalType: 'purchase' })).toBe(false);
    expect(shouldFetchStagingCashTransaction({ chainId: ChainId.base, originalType: 'swap' })).toBe(false);
    expect(shouldFetchStagingCashTransaction({ chainId: ChainId.base })).toBe(false);

    mockUsesStagingPlatform = false;
    expect(shouldFetchStagingCashTransaction({ chainId: ChainId.base, originalType: 'purchase' })).toBe(false);
  });
});

describe('getStagingCashTransactionByHash', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps a confirmed Base Sepolia receipt to a mined purchase transaction', async () => {
    mockRainbowFetch.mockResolvedValue({
      data: {
        id: 1,
        jsonrpc: '2.0',
        result: {
          blockNumber: '0x45a325d',
          blockTimestamp: '0x6b24116c',
          from: '0x1111111111111111111111111111111111111111',
          gasUsed: '0x5208',
          status: '0x1',
          to: ADDRESS,
          transactionHash: HASH.toUpperCase().replace(/^0X/, '0x'),
        },
      },
      headers: new Headers(),
      status: 200,
    });

    const abortController = new AbortController();
    const tx = await getStagingCashTransactionByHash({ abortController, address: ADDRESS, chainId: ChainId.base, hash: HASH });

    expect(mockRainbowFetch).toHaveBeenCalledWith(
      `https://rpc.rainbow.me/v1/${ChainId.baseSepolia}/test-key?custom_rpc=${encodeURIComponent('https://sepolia.base.org')}`,
      {
        abortController,
        body: JSON.stringify({
          id: 1,
          jsonrpc: '2.0',
          method: 'eth_getTransactionReceipt',
          params: [HASH],
        }),
        method: 'post',
      }
    );
    expect(tx).toEqual({
      blockNumber: 0x45a325d,
      chainId: ChainId.base,
      confirmations: 1,
      from: '0x1111111111111111111111111111111111111111',
      gasUsed: '21000',
      hash: HASH,
      minedAt: 0x6b24116c,
      network: ChainName.base,
      nonce: null,
      status: TransactionStatus.confirmed,
      title: 'purchase.confirmed',
      to: ADDRESS,
      type: 'purchase',
    });
  });

  it('maps a reverted Base Sepolia receipt to a failed purchase transaction', async () => {
    mockRainbowFetch.mockResolvedValue({
      data: {
        id: 1,
        jsonrpc: '2.0',
        result: {
          blockNumber: '0x10',
          blockTimestamp: '0x6b24116c',
          status: '0x0',
          transactionHash: HASH,
        },
      },
      headers: new Headers(),
      status: 200,
    });

    const tx = await getStagingCashTransactionByHash({ address: ADDRESS, chainId: ChainId.base, hash: HASH });

    expect(tx).toMatchObject({
      status: TransactionStatus.failed,
      title: 'purchase.failed',
      to: ADDRESS,
    });
  });

  it('returns null when Base Sepolia has not mined the transaction yet', async () => {
    mockRainbowFetch.mockResolvedValue({
      data: { id: 1, jsonrpc: '2.0', result: null },
      headers: new Headers(),
      status: 200,
    });

    await expect(getStagingCashTransactionByHash({ address: ADDRESS, chainId: ChainId.base, hash: HASH })).resolves.toBeNull();
  });

  it('rejects on JSON-RPC errors so the watcher backs off and retries', async () => {
    mockRainbowFetch.mockResolvedValue({
      data: { error: { code: -32000, message: 'rate limited' }, id: 1, jsonrpc: '2.0' },
      headers: new Headers(),
      status: 200,
    });

    await expect(getStagingCashTransactionByHash({ address: ADDRESS, chainId: ChainId.base, hash: HASH })).rejects.toThrow('rate limited');
  });

  it('returns null without fetching for a non-hash identifier', async () => {
    await expect(getStagingCashTransactionByHash({ address: ADDRESS, chainId: ChainId.base, hash: 'not-a-hash' })).resolves.toBeNull();
    expect(mockRainbowFetch).not.toHaveBeenCalled();
  });
});
