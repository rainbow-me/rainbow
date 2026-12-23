import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TransactionStatus, type RainbowTransaction } from '@/entities/transactions';
import { ChainId } from '@/features/network/types/backendNetworks';

import { detectSilentlyDroppedTransaction, SILENT_DROP_GRACE_PERIOD_MS } from './droppedTransactionDetection';

const mockGetTransaction = vi.fn();
const mockGetTransactionCount = vi.fn();
const mockGetNonce = vi.fn();
const mockSetNonce = vi.fn();

vi.mock('@/handlers/web3', () => ({
  getProvider: () => ({
    getTransaction: (...args: unknown[]) => mockGetTransaction(...args),
    getTransactionCount: (...args: unknown[]) => mockGetTransactionCount(...args),
  }),
}));

vi.mock('@/state/nonces', () => ({
  nonceActions: {
    getNonce: (...args: unknown[]) => mockGetNonce(...args),
    setNonce: (...args: unknown[]) => mockSetNonce(...args),
  },
}));

const NOW = 1_800_000_000_000;
const FROM = '0x1111111111111111111111111111111111111111';
const HASH = '0x2222222222222222222222222222222222222222222222222222222222222222';

function buildTransaction(overrides: Partial<RainbowTransaction> = {}): RainbowTransaction {
  return {
    chainId: ChainId.arbitrum,
    from: FROM,
    hash: HASH,
    nonce: 7,
    status: TransactionStatus.pending,
    timestamp: NOW - SILENT_DROP_GRACE_PERIOD_MS - 1,
    title: 'send.pending',
    type: 'send',
    ...overrides,
  } as RainbowTransaction;
}

describe('detectSilentlyDroppedTransaction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTransaction.mockResolvedValue(null);
    mockGetTransactionCount.mockResolvedValue(7);
    mockGetNonce.mockReturnValue({ currentNonce: 9 });
  });

  it('ignores chains that do not drop transactions silently', async () => {
    expect(await detectSilentlyDroppedTransaction(buildTransaction({ chainId: ChainId.base }), NOW)).toBe(false);
    expect(mockGetTransaction).not.toHaveBeenCalled();
  });

  it('waits for the grace period before checking the node', async () => {
    expect(await detectSilentlyDroppedTransaction(buildTransaction({ timestamp: NOW - 1_000 }), NOW)).toBe(false);
    expect(mockGetTransaction).not.toHaveBeenCalled();
  });

  it('keeps a transaction the node still knows as pending', async () => {
    mockGetTransaction.mockResolvedValue({ hash: HASH });
    expect(await detectSilentlyDroppedTransaction(buildTransaction(), NOW)).toBe(false);
    expect(mockSetNonce).not.toHaveBeenCalled();
  });

  it('flags an unknown transaction as dropped and rolls the local nonce back to reuse its nonce', async () => {
    expect(await detectSilentlyDroppedTransaction(buildTransaction(), NOW)).toBe(true);
    expect(mockSetNonce).toHaveBeenCalledWith({ address: FROM, chainId: ChainId.arbitrum, currentNonce: 6 });
  });

  it('does not roll back the nonce when another transaction already used it', async () => {
    mockGetTransactionCount.mockResolvedValue(8);
    expect(await detectSilentlyDroppedTransaction(buildTransaction(), NOW)).toBe(true);
    expect(mockSetNonce).not.toHaveBeenCalled();
  });

  it('does not move the local nonce forward', async () => {
    mockGetNonce.mockReturnValue({ currentNonce: 5 });
    expect(await detectSilentlyDroppedTransaction(buildTransaction(), NOW)).toBe(true);
    expect(mockSetNonce).not.toHaveBeenCalled();
  });
});
