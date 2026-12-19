import { beforeEach, expect, it, vi } from 'vitest';

import { TransactionStatus, type RainbowTransaction } from '@/entities/transactions/transaction';
import { usePendingTransactionsStore } from '@/state/pendingTransactions';

import useAccountTransactions from './useAccountTransactions';

const history = vi.hoisted(() => ({ transactions: [] as RainbowTransaction[] }));
vi.mock('react', async () => ({
  ...(await vi.importActual<typeof import('react')>('react')),
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock('@/state/pendingTransactions', async importOriginal => {
  const actual = await importOriginal<typeof import('@/state/pendingTransactions')>();
  return {
    ...actual,
    usePendingTransactionsStore: Object.assign(
      (selector: (state: ReturnType<typeof actual.usePendingTransactionsStore.getState>) => unknown) =>
        selector(actual.usePendingTransactionsStore.getState()),
      actual.usePendingTransactionsStore
    ),
  };
});
vi.mock('@/components/rainbow-toast/useRainbowToastsStore', () => ({ rainbowToastsActions: { handleTransaction: vi.fn() } }));
vi.mock('@/resources/transactions/consolidatedTransactions', () => ({
  useConsolidatedTransactions: () => ({ data: { pages: [history] } }),
}));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({
  userAssetsStoreManager: (selector: (state: { currency: string }) => unknown) => selector({ currency: 'USD' }),
}));
vi.mock('@/state/wallets/walletsStore', () => ({ useAccountAddress: () => 'owner' }));
vi.mock('./useContacts', () => ({ default: () => ({ contacts: {} }) }));
vi.mock('@/helpers/buildTransactionsSections', () => ({ buildTransactionsSections: () => [] }));

const transaction: RainbowTransaction = {
  hash: '0xsource',
  chainId: 8453,
  status: TransactionStatus.confirmed,
  type: 'swap',
  from: 'owner',
  to: null,
  network: 'base',
  title: 'swap.confirmed',
};

beforeEach(() => {
  usePendingTransactionsStore.getState().clearPendingTransactions();
  history.transactions = [];
});

it('keeps the complete v2 swap visible instead of an indexed source-only transaction', () => {
  const local = { ...transaction, relayV2: { status: 'SUBMISSION_UNCERTAIN' as const, expiresAtMs: 0 } };
  history.transactions = [{ ...transaction, type: 'send' }];
  usePendingTransactionsStore.getState().setPendingTransactions({ address: 'owner', pendingTransactions: [local] });
  expect(useAccountTransactions().transactions).toEqual([local]);
});

it('continues to prefer indexed history for legacy transactions', () => {
  const indexed = { ...transaction, description: 'Indexed' };
  history.transactions = [indexed];
  usePendingTransactionsStore.getState().setPendingTransactions({ address: 'owner', pendingTransactions: [transaction] });
  expect(useAccountTransactions().transactions).toEqual([indexed]);
});
