import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { TransactionStatus, type PendingTransaction, type RainbowTransaction } from '@/entities/transactions';
import { backendNetworksActions } from '@/features/network/stores/backendNetworksStore';
import { queryClient } from '@/react-query';
import { consolidatedTransactionsQueryKey } from '@/resources/transactions/consolidatedTransactions';
import { fetchRawTransaction } from '@/resources/transactions/transaction';
import { usePendingTransactionsStore } from '@/state/pendingTransactions';

import useAccountTransactions from './useAccountTransactions';
import { watchPendingTransaction } from './useWatchPendingTxs';

const mocks = vi.hoisted(() => ({ get: vi.fn(), toast: vi.fn(), history: [] as RainbowTransaction[] }));
vi.mock('react', async importOriginal => ({
  ...(await importOriginal<typeof import('react')>()),
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock('@/env', () => ({ IS_TEST: false, IS_DEV: false, IS_PROD: false, RPC_PROXY_API_KEY: undefined }));
vi.mock('@/analytics', () => ({ analytics: { track: vi.fn() } }));
vi.mock('@/features/delegation/utils/relayService', () => ({ relayService: { getStatus: vi.fn() } }));
vi.mock('@/features/cash/utils/mockCashTransactionByHash', () => ({ getMockCashTransactionByHash: vi.fn() }));
vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({ get: mocks.get }) }));
vi.mock('@/components/rainbow-toast/useRainbowToastsStore', () => ({ rainbowToastsActions: { handleTransaction: mocks.toast } }));
vi.mock('@/state/assetUpdates/assetUpdates', () => ({ useAssetUpdatesStore: { getState: () => ({ addWatchedTransactions: vi.fn() }) } }));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({
  useSolanaBalancesAddress: { getState: () => undefined },
  useSolanaBalancesStore: { getState: () => ({ fetch: vi.fn() }) },
}));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({
  userAssetsStoreManager: (selector: (state: { currency: string }) => unknown) => selector({ currency: 'USD' }),
}));
vi.mock('@/state/wallets/walletsStore', () => ({ useAccountAddress: () => '0x123', getAccountAddress: () => '0x123' }));
vi.mock('./useContacts', () => ({ default: () => ({ contacts: {} }) }));
vi.mock('@/helpers/buildTransactionsSections', () => ({ buildTransactionsSections: () => [] }));
vi.mock('@/resources/transactions/consolidatedTransactions', () => ({
  consolidatedTransactionsQueryKey: (params: unknown) => ['consolidatedTransactions', params],
  useConsolidatedTransactions: () => ({ data: { pages: [{ transactions: mocks.history }] } }),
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

const ADDRESS = '0x123';
const HASH = `0x${'a'.repeat(64)}`;
const ASSET_CODE = '0x176211869cA2b568f2A7D4EE941E073a821EE1ff';

// Matches the gateway omission observed on the confirmed Linea USDC bridge.
function response(assetCode?: string, status: TransactionStatus = TransactionStatus.confirmed) {
  return {
    result: {
      hash: HASH,
      status,
      network: 'linea',
      addressFrom: ADDRESS,
      addressTo: '0x59916DA825D2D2eC1BF878D71c88826F6633ecca',
      minedAt: '2026-12-18T21:34:41Z',
      blockNumber: '32932559',
      nonce: '6',
      meta: { type: 'deposit', action: 'Deposit Erc20' },
      changes: [
        { asset: { assetCode, decimals: 6, name: 'USD Coin', symbol: 'USDC', network: 'linea' }, quantity: '2220000', direction: 'out' },
      ],
    },
  };
}

const fetchArgs = { address: ADDRESS, chainId: 59144, currency: 'USD', hash: HASH } as const;
let pending: PendingTransaction;

beforeEach(async () => {
  vi.clearAllMocks();
  queryClient.clear();
  mocks.history = [];
  usePendingTransactionsStore.getState().clearPendingTransactions();
  mocks.get.mockResolvedValue({ data: response(ASSET_CODE) });
  const transaction = await fetchRawTransaction(fetchArgs);
  if (!transaction) throw new Error('Missing fixture transaction');
  pending = { ...transaction, type: 'bridge', status: TransactionStatus.pending, title: 'bridge.pending' };
  usePendingTransactionsStore.getState().setPendingTransactions({ address: ADDRESS, pendingTransactions: [pending] });
});

afterEach(() => {
  vi.restoreAllMocks();
  queryClient.clear();
  usePendingTransactionsStore.getState().clearPendingTransactions();
});

it.each(['bridge', 'send'] as const)(
  'confirms a %s without assetCode and keeps local details until usable history replaces them',
  async type => {
    pending = { ...pending, type, title: `${type}.pending` };
    usePendingTransactionsStore.getState().setPendingTransactions({ address: ADDRESS, pendingTransactions: [pending] });
    mocks.get.mockResolvedValue({ data: response() });
    const refetch = vi.spyOn(queryClient, 'refetchQueries').mockImplementation(async () => {
      const transaction = await fetchRawTransaction(fetchArgs);
      if (!transaction) throw new Error('Missing history fixture');
      mocks.history = [transaction];
      queryClient.setQueryData(
        consolidatedTransactionsQueryKey({
          address: ADDRESS,
          currency: 'USD',
          chainIds: backendNetworksActions.getTransactionsSupportedChainIds(),
        }),
        {
          pages: [{ transactions: mocks.history }],
        }
      );
    });

    await watchPendingTransaction({ ...fetchArgs, transaction: pending, abortController: new AbortController() });
    await vi.waitFor(() => expect(mocks.history).toHaveLength(1));
    await Promise.resolve();

    const store = usePendingTransactionsStore.getState();
    expect(store.getPendingTransactions(ADDRESS)).toEqual([]);
    const [confirmed] = store.pendingTransactions[ADDRESS] ?? [];
    expect(confirmed).toMatchObject({
      status: TransactionStatus.confirmed,
      title: `${type}.confirmed`,
      asset: pending.asset,
      changes: pending.changes,
    });
    expect(useAccountTransactions().transactions).toEqual([confirmed]);
    expect(mocks.history[0].changes).toEqual([]);
    expect(mocks.history[0].asset).toBeUndefined();

    mocks.get.mockImplementation(async (_url: string, options: { params: { hash: string } }) => {
      const data = response(ASSET_CODE);
      return { data: { ...data, result: { ...data.result, hash: options.params.hash } } };
    });
    await watchPendingTransaction({ ...fetchArgs, transaction: pending, abortController: new AbortController() });
    expect(refetch).toHaveBeenCalledTimes(1);
    // A later poll reconciles previously confirmed overlays too.
    const otherPending = { ...pending, hash: `0x${'b'.repeat(64)}`, nonce: 7 };
    store.addPendingTransaction({ address: ADDRESS, pendingTransaction: otherPending });
    await watchPendingTransaction({ ...fetchArgs, transaction: otherPending, abortController: new AbortController() });
    await vi.waitFor(() => expect(mocks.history[0]?.asset?.address).toBe(ASSET_CODE));
    await Promise.resolve();
    expect(useAccountTransactions().transactions.filter(transaction => transaction.hash === HASH)).toEqual(mocks.history);
    expect(usePendingTransactionsStore.getState().pendingTransactions[ADDRESS]?.some(transaction => transaction.hash === HASH)).toBe(false);
  }
);

it.each([TransactionStatus.pending, TransactionStatus.failed])('preserves %s status when metadata is missing', async status => {
  mocks.get.mockResolvedValue({ data: response(undefined, status) });
  vi.spyOn(queryClient, 'refetchQueries').mockResolvedValue();
  await watchPendingTransaction({ ...fetchArgs, transaction: pending, abortController: new AbortController() });
  expect(usePendingTransactionsStore.getState().getPendingTransactions(ADDRESS)).toHaveLength(status === TransactionStatus.pending ? 1 : 0);
  expect(mocks.toast.mock.calls.map(([transaction]) => transaction.status)).toEqual(status === TransactionStatus.failed ? [status] : []);
});

it('applies mined evidence while preserving send details when assetCode is missing', async () => {
  pending = { ...pending, type: 'send', title: 'send.pending', minedAt: null, blockNumber: undefined, confirmations: undefined };
  usePendingTransactionsStore.getState().setPendingTransactions({ address: ADDRESS, pendingTransactions: [pending] });
  const data = response();
  mocks.get.mockResolvedValue({ data: { ...data, result: { ...data.result, blockNumber: 32932559, blockConfirmations: 12 } } });
  vi.spyOn(queryClient, 'refetchQueries').mockResolvedValue();

  await watchPendingTransaction({ ...fetchArgs, transaction: pending, abortController: new AbortController() });
  expect(usePendingTransactionsStore.getState().pendingTransactions[ADDRESS]?.[0]).toMatchObject({
    status: TransactionStatus.confirmed,
    title: 'send.confirmed',
    asset: pending.asset,
    changes: pending.changes,
    blockNumber: 32932559,
    confirmations: 12,
    minedAt: Date.parse(data.result.minedAt) / 1000,
  });
});

it('does not turn a failed lookup into confirmation', async () => {
  const error = new Error('network unavailable');
  mocks.get.mockRejectedValue(error);
  await expect(watchPendingTransaction({ ...fetchArgs, transaction: pending, abortController: new AbortController() })).rejects.toBe(error);
  expect(usePendingTransactionsStore.getState().getPendingTransactions(ADDRESS)).toEqual([pending]);
});
