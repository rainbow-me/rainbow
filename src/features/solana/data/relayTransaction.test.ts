import { describe, expect, it, vi } from 'vitest';

import { TransactionDirection, TransactionStatus } from '@/entities/transactions';
import { activityValues } from '@/helpers/transactions';
import { RelayExecutionStatus, type ExecutionStatus } from '@rainbow-me/solana-sdk';

import { applyRelayV2Status, type RelayV2Transaction } from './relayTransaction';

vi.mock('@/features/solana/data/relayService', () => ({ getRelayV2Service: vi.fn() }));
vi.mock('@/features/currency/utils/nativeDisplay', () => ({}));
vi.mock('@/screens/token-launcher/state/rainbowSuperTokenStore', () => ({ useSuperTokenStore: {} }));

const EXECUTION_ID = `0x${'01'.repeat(32)}` as const;
const HASH = `0x${'ab'.repeat(32)}` as const;
const CONFIRMED = {
  status: RelayExecutionStatus.Confirmed,
  onchain: { source: { kind: 'evm', chainId: 8453, hashes: [HASH] } },
} satisfies Pick<ExecutionStatus, 'status' | 'onchain'>;

/** Assets carry the wallet balance, as they do when picked in the swap screen. */
function buildTransaction(balance?: { amount: string; display: string }): RelayV2Transaction {
  const eth = {
    address: 'eth',
    chainId: 8453,
    decimals: 18,
    name: 'Ethereum',
    network: 'base',
    symbol: 'ETH',
    uniqueId: 'eth_8453',
    balance,
  };
  const sol = {
    address: 'sol',
    chainId: 1399811149,
    decimals: 9,
    name: 'Solana',
    network: 'solana',
    symbol: 'SOL',
    uniqueId: 'sol',
    balance,
  };
  return {
    asset: eth,
    chainId: 8453,
    changes: [
      { asset: eth, direction: TransactionDirection.OUT, value: '1000000000000000' },
      { asset: sol, direction: TransactionDirection.IN, value: '25000000' },
    ],
    from: null,
    hash: EXECUTION_ID,
    network: 'base',
    relayExecutionId: EXECUTION_ID,
    relayV2: { status: RelayExecutionStatus.Pending, expiresAtMs: 1 },
    status: TransactionStatus.pending,
    title: 'swap.pending',
    to: null,
    type: 'swap',
  } as RelayV2Transaction;
}

describe('applyRelayV2Status', () => {
  it.each([
    ['held tokens', { amount: '99', display: '99' }],
    ['tokens not held', undefined],
  ])('shows the quote while pending, then the exact input and an unavailable received amount: %s', (_, balance) => {
    const pending = buildTransaction(balance);
    expect(activityValues(pending, 'USD')).toEqual(['0.001 ETH', '+0.025 SOL']);

    const confirmed = applyRelayV2Status(pending, CONFIRMED);
    expect(activityValues(confirmed, 'USD')).toEqual(['0.001 ETH', '— SOL']);
    expect(confirmed.changes?.[1]).toMatchObject({ value: '25000000', asset: { balance: undefined } });
  });

  it.each([RelayExecutionStatus.Failed, RelayExecutionStatus.Reverted])(
    'shows the attempted input, not the wallet balance, for %s',
    status => {
      const failed = applyRelayV2Status(buildTransaction({ amount: '99', display: '99' }), { status });
      expect(failed.status).toBe(TransactionStatus.failed);
      expect(activityValues(failed, 'USD')).toEqual(['0.001 ETH', '— SOL']);
    }
  );

  it('keeps the same record when polling finds no change', () => {
    const pending = buildTransaction();
    const submitted = applyRelayV2Status(pending, { ...CONFIRMED, status: RelayExecutionStatus.Pending });
    expect(submitted).not.toBe(pending);
    expect(submitted.hash).toBe(HASH);
    expect(applyRelayV2Status(submitted, structuredClone({ ...CONFIRMED, status: RelayExecutionStatus.Pending }))).toBe(submitted);
  });
});
