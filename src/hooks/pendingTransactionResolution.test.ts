import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TransactionDirection, TransactionStatus } from '@/entities/transactions';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { type RelayV2Transaction } from '@/features/solana/data/relayTransaction';
import { logger } from '@/logger';
import { RelayExecutionStatus as RelayV2Status } from '@rainbow-me/solana-sdk';

import { resolveTrackedTransaction } from './pendingTransactionResolution';

const mockFetchRawTransaction = vi.fn();
const mockGetStatus = vi.fn();

vi.mock('@/logger', () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
  },
  RainbowError: class RainbowError extends Error {},
}));

vi.mock('@/resources/transactions/transaction', () => ({
  fetchRawTransaction: (...args: unknown[]) => mockFetchRawTransaction(...args),
}));

vi.mock('@/features/delegation/utils/relayService', () => ({
  relayService: {
    getStatus: (...args: unknown[]) => mockGetStatus(...args),
  },
}));

const mockGetV2Status = vi.fn();
vi.mock('@/features/solana/data/relayService', () => ({
  getRelayV2Service: () => ({ getStatus: mockGetV2Status, isExecutionNotFoundError: () => false }),
}));

describe('pendingTransactionResolution', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('tracks a managed transaction by relay status even after an onchain hash appears', async () => {
    mockGetStatus.mockResolvedValue(
      buildRelayStatus({
        status: 'PENDING',
        txHash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      })
    );
    mockFetchRawTransaction.mockResolvedValue({
      ...buildManagedPendingTransaction(),
      hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      status: TransactionStatus.pending,
    });

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction: buildManagedPendingTransaction(),
    });

    expect(resolution).toMatchObject({
      kind: 'pending',
      transaction: expect.objectContaining({
        hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
        relayExecutionId: 'execution-1',
      }),
    });
    expect(resolution.relayStatus?.status).toBe('PENDING');
    expect(mockFetchRawTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        address: '0x123',
        chainId: 8453,
        currency: 'ETH',
        hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      })
    );
  });

  it('keeps an unchanged onchain pending transaction while the backend has not indexed it yet', async () => {
    const transaction = buildOnchainPendingTransaction();
    mockFetchRawTransaction.mockResolvedValue(null);

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction,
    });

    expect(resolution).toMatchObject({
      kind: 'pending',
      transaction,
    });
    expect(resolution.transaction).toBe(transaction);
  });

  it('propagates onchain lookup failures to the owning watcher', async () => {
    const error = new Error('rate limited');
    mockFetchRawTransaction.mockRejectedValue(error);

    await expect(
      resolveTrackedTransaction({
        abortController: null,
        address: '0x123',
        currency: 'ETH',
        transaction: buildOnchainPendingTransaction(),
      })
    ).rejects.toBe(error);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('keeps a managed pending transaction unchanged while relay is still working and no hash exists', async () => {
    const transaction = buildManagedPendingTransaction();
    mockGetStatus.mockResolvedValue(
      buildRelayStatus({
        status: 'PENDING',
      })
    );

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction,
    });

    expect(resolution).toMatchObject({
      kind: 'pending',
      transaction,
    });
    expect(resolution.transaction).toBe(transaction);
    expect(mockFetchRawTransaction).not.toHaveBeenCalled();
  });

  it('propagates relay refresh failures to the owning watcher', async () => {
    const error = new Error('relay unavailable');
    mockGetStatus.mockRejectedValue(error);

    await expect(
      resolveTrackedTransaction({
        abortController: null,
        address: '0x123',
        currency: 'ETH',
        transaction: buildManagedConfirmedTransaction(),
      })
    ).rejects.toBe(error);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('keeps a confirmed managed transaction settled while relay exposes a late origin hash', async () => {
    mockGetStatus.mockResolvedValue(
      buildRelayStatus({
        status: 'PENDING',
        txHash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      })
    );

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction: buildManagedConfirmedTransaction(),
    });

    expect(resolution).toMatchObject({
      kind: 'settled',
      transaction: expect.objectContaining({
        hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
        relayExecutionId: 'execution-1',
        status: TransactionStatus.confirmed,
        title: 'swap.confirmed',
      }),
    });
    expect(mockFetchRawTransaction).not.toHaveBeenCalled();
  });

  it('settles a managed failure before an onchain hash exists', async () => {
    mockGetStatus.mockResolvedValue(
      buildRelayStatus({
        status: 'FAILED',
      })
    );

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction: buildManagedPendingTransaction(),
    });

    expect(resolution).toMatchObject({
      kind: 'settled',
      transaction: expect.objectContaining({
        hash: 'execution-1',
        relayExecutionId: 'execution-1',
        status: TransactionStatus.failed,
        title: 'swap.failed',
      }),
    });
  });

  it('resolves a relay-confirmed managed transaction immediately once an onchain hash exists', async () => {
    mockGetStatus.mockResolvedValue(
      buildRelayStatus({
        status: 'CONFIRMED',
        txHash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      })
    );

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction: buildManagedPendingTransaction(),
    });

    expect(resolution).toMatchObject({
      kind: 'settled',
      transaction: expect.objectContaining({
        hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
        relayExecutionId: 'execution-1',
        status: TransactionStatus.confirmed,
        title: 'swap.confirmed',
      }),
    });
    expect(mockFetchRawTransaction).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('resolves a plain confirmed transaction even before mined metadata arrives', async () => {
    const asset = {
      address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as const,
      chainId: 8453,
      decimals: 18,
      name: 'Token A',
      network: 'Base',
      symbol: 'TKNA',
      uniqueId: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa_8453',
    };

    const originalTransaction = {
      ...buildOnchainPendingTransaction(),
      changes: [
        {
          asset,
          direction: TransactionDirection.OUT,
        },
      ],
    };

    mockFetchRawTransaction.mockResolvedValue({
      ...buildOnchainPendingTransaction(),
      changes: [],
      status: TransactionStatus.confirmed,
    });

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction: originalTransaction,
    });

    expect(resolution).toEqual({
      kind: 'settled',
      transaction: expect.objectContaining({
        changes: originalTransaction.changes,
        hash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        status: TransactionStatus.confirmed,
        title: 'swap.confirmed',
      }),
    });
  });

  it('preserves local purchase display metadata when the fetched onchain transaction confirms', async () => {
    const originalTransaction = {
      ...buildPurchasePendingTransaction(),
      amount: '25',
      description: '$25',
    };
    mockFetchRawTransaction.mockResolvedValue({
      ...buildPurchasePendingTransaction(),
      asset: {
        address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
        chainId: 8453,
        decimals: 6,
        name: 'USD Coin',
        network: 'base',
        symbol: 'USDC',
        uniqueId: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913_8453',
      },
      blockNumber: 1,
      confirmations: 1,
      description: 'USD Coin',
      minedAt: 100,
      nonce: -2,
      status: TransactionStatus.confirmed,
      title: 'purchase.confirmed',
    });

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction: originalTransaction,
    });

    expect(resolution).toEqual({
      kind: 'settled',
      transaction: expect.objectContaining({
        amount: '25',
        description: '$25',
        hash: 'mock-tx-order-1',
        nonce: null,
        status: TransactionStatus.confirmed,
        title: 'purchase.confirmed',
      }),
    });
  });

  it('settles a managed failure after an onchain hash exists', async () => {
    mockGetStatus.mockResolvedValue(
      buildRelayStatus({
        status: 'FAILED',
        txHash: '0x2222222222222222222222222222222222222222222222222222222222222222',
      })
    );

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction: buildManagedPendingTransaction(),
    });

    expect(resolution).toMatchObject({
      kind: 'settled',
      transaction: expect.objectContaining({
        hash: '0x2222222222222222222222222222222222222222222222222222222222222222',
        relayExecutionId: 'execution-1',
        status: TransactionStatus.failed,
        title: 'swap.failed',
      }),
    });
    expect(mockFetchRawTransaction).not.toHaveBeenCalled();
  });

  it('trusts relay confirmation even when onchain evidence has not been attached yet', async () => {
    mockGetStatus.mockResolvedValue(
      buildRelayStatus({
        status: 'CONFIRMED',
      })
    );

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction: buildManagedPendingTransaction(),
    });

    expect(resolution).toMatchObject({
      kind: 'settled',
      transaction: expect.objectContaining({
        hash: 'execution-1',
        relayExecutionId: 'execution-1',
        status: TransactionStatus.confirmed,
        title: 'swap.confirmed',
      }),
    });
    expect(logger.warn).toHaveBeenCalledWith(
      '[resolveTrackedTransaction]: managed relay execution finished without onchain transaction evidence',
      expect.objectContaining({
        executionId: 'execution-1',
        status: 'CONFIRMED',
      })
    );
  });

  it('preserves mined metadata when the fetched onchain transaction is fully indexed', async () => {
    mockFetchRawTransaction.mockResolvedValue({
      ...buildOnchainPendingTransaction(),
      blockNumber: 1,
      confirmations: 1,
      hash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      minedAt: 100,
      status: TransactionStatus.confirmed,
    });

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction: buildOnchainPendingTransaction(),
    });

    expect(resolution).toMatchObject({
      kind: 'settled',
      transaction: expect.objectContaining({
        blockNumber: 1,
        confirmations: 1,
        hash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        minedAt: 100,
        status: TransactionStatus.confirmed,
        title: 'swap.confirmed',
      }),
    });
    expect(mockFetchRawTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        address: '0x123',
        chainId: 8453,
        currency: 'ETH',
        hash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      })
    );
  });

  it('resolves through the onchain owner when relay is still pending but mined metadata already exists', async () => {
    mockGetStatus.mockResolvedValue(
      buildRelayStatus({
        status: 'PENDING',
        txHash: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      })
    );
    mockFetchRawTransaction.mockResolvedValue({
      ...buildOnchainPendingTransaction(),
      blockNumber: 1,
      confirmations: 1,
      hash: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      minedAt: 100,
      status: TransactionStatus.confirmed,
    });

    const resolution = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'ETH',
      transaction: buildManagedPendingTransaction(),
    });

    expect(resolution).toMatchObject({
      kind: 'settled',
      transaction: expect.objectContaining({
        blockNumber: 1,
        confirmations: 1,
        hash: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        minedAt: 100,
        relayExecutionId: 'execution-1',
        status: TransactionStatus.confirmed,
        title: 'swap.confirmed',
      }),
    });
    expect(mockFetchRawTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        address: '0x123',
        chainId: 8453,
        currency: 'ETH',
        hash: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      })
    );
    expect(logger.warn).not.toHaveBeenCalled();
  });
});

function buildManagedPendingTransaction() {
  return {
    asset: null,
    chainId: 8453,
    from: null,
    hash: 'execution-1',
    network: 'Base',
    nonce: 7,
    relayExecutionId: 'execution-1',
    status: TransactionStatus.pending,
    title: 'swap.pending',
    to: null,
    type: 'swap' as const,
  };
}

function buildManagedConfirmedTransaction() {
  return {
    ...buildManagedPendingTransaction(),
    status: TransactionStatus.confirmed,
    title: 'swap.confirmed',
  };
}

function buildOnchainPendingTransaction() {
  return {
    asset: null,
    chainId: 8453,
    from: null,
    hash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    network: 'Base',
    nonce: 7,
    status: TransactionStatus.pending,
    title: 'swap.pending',
    to: null,
    type: 'swap' as const,
  };
}

function buildPurchasePendingTransaction() {
  return {
    asset: null,
    chainId: 8453,
    from: null,
    hash: 'mock-tx-order-1',
    network: 'base',
    nonce: null,
    status: TransactionStatus.pending,
    title: 'purchase.pending',
    to: '0x123',
    type: 'purchase' as const,
  };
}

function buildRelayStatus({ status, txHash }: { status: 'PENDING' | 'FAILED' | 'CONFIRMED'; txHash?: `0x${string}` }) {
  return {
    status: {
      status,
      updatedAtMs: 0,
      onchain: txHash
        ? {
            type: 'singlechain' as const,
            origin: {
              chainId: 8453,
              txHashes: [txHash],
            },
          }
        : undefined,
    },
  };
}

describe('v2 queue resolution', () => {
  const id = `0x${'01'.repeat(32)}` as const;
  function transaction(chainId = SOLANA_CHAIN_ID): RelayV2Transaction {
    return {
      ...buildManagedPendingTransaction(),
      chainId,
      hash: id,
      relayExecutionId: id,
      relayV2: { status: 'SUBMISSION_UNCERTAIN', expiresAtMs: Date.now() + 60000 },
    };
  }
  beforeEach(() => vi.clearAllMocks());

  it.each([SOLANA_CHAIN_ID, 8453])('uses v2 for source chain %s and keeps uncertain executions pending', async chainId => {
    mockGetV2Status.mockResolvedValue({ status: RelayV2Status.Pending, updatedAtMs: 1 });
    const result = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'USD',
      transaction: transaction(chainId),
    });
    expect(result).toMatchObject({
      kind: 'pending',
      transaction: { relayExecutionId: id, status: 'pending', relayV2: { status: 'PENDING' } },
    });
    expect(mockGetV2Status).toHaveBeenCalledWith(id);
    expect(mockGetStatus).not.toHaveBeenCalled();
    expect(mockFetchRawTransaction).not.toHaveBeenCalled();
  });

  it('preserves Solana signature casing and uses its explorer without an EVM lookup', async () => {
    const signature = 'AbCdEfGh'.repeat(11);
    const onchain = { source: { kind: 'solana', cluster: 'mainnet', signatures: [signature] } };
    mockGetV2Status.mockResolvedValue({ status: RelayV2Status.Confirmed, updatedAtMs: 1, onchain });
    const result = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'USD',
      transaction: transaction(),
    });
    expect(result).toMatchObject({
      kind: 'settled',
      transaction: { status: 'confirmed', hash: signature, explorerUrl: `https://solscan.io/tx/${signature}`, relayV2: { onchain } },
    });
    expect(mockGetStatus).not.toHaveBeenCalled();
    expect(mockFetchRawTransaction).not.toHaveBeenCalled();
  });

  it('retains both EVM source hashes and Solana destination evidence', async () => {
    const hash = `0x${'ab'.repeat(32)}`;
    const onchain = {
      source: { kind: 'evm', chainId: 8453, hashes: [hash] },
      destination: { kind: 'solana', cluster: 'mainnet', signatures: ['AbCdEfGh'.repeat(11)] },
    };
    mockGetV2Status.mockResolvedValue({ status: RelayV2Status.Confirmed, updatedAtMs: 1, onchain });
    const result = await resolveTrackedTransaction({
      abortController: null,
      address: '0x123',
      currency: 'USD',
      transaction: transaction(8453),
    });
    expect(result).toMatchObject({ kind: 'settled', transaction: { hash, relayV2: { onchain } } });
  });

  it('propagates unavailable status without converting uncertainty to failure', async () => {
    const pending = transaction();
    const error = new Error('offline');
    mockGetV2Status.mockRejectedValue(error);
    await expect(
      resolveTrackedTransaction({ abortController: null, address: '0x123', currency: 'USD', transaction: pending })
    ).rejects.toBe(error);
    expect(pending.status).toBe('pending');
    expect(pending.relayV2.status).toBe('SUBMISSION_UNCERTAIN');
  });
});
