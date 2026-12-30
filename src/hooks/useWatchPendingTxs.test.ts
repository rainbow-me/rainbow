import type { Address } from 'viem';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { useRainbowToastsStore } from '@/components/rainbow-toast/useRainbowToastsStore';
import type { ParsedAddressAsset } from '@/entities/tokens';
import {
  TransactionDirection,
  TransactionStatus,
  type PendingTransaction,
  type RainbowTransaction,
  type SettledTransaction,
} from '@/entities/transactions';
import { backendNetworksActions } from '@/features/network/stores/backendNetworksStore';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { applyRelayV2Status, isRelayV2Transaction } from '@/features/solana/data/relayTransaction';
import { queryClient } from '@/react-query';
import { fetchRawTransaction } from '@/resources/transactions/transaction';
import { useAssetUpdatesStore } from '@/state/assetUpdates/assetUpdates';
import { pendingTransactionsActions, usePendingTransactionsStore } from '@/state/pendingTransactions';
import { RelayExecutionStatus } from '@rainbow-me/sdk';
import { RelayExecutionStatus as RelayV2ExecutionStatus } from '@rainbow-me/solana-sdk';
import { SwapType } from '@rainbow-me/swaps';

import { resolveTrackedTransaction } from './pendingTransactionResolution';
import { useWatchPendingTransactions, watchPendingTransaction } from './useWatchPendingTxs';

const mockRefreshSolanaBalances = vi.fn().mockResolvedValue(null);
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({
  useSolanaBalancesAddress: { getState: () => 'solana-owner' },
  useSolanaBalancesStore: { getState: () => ({ fetch: mockRefreshSolanaBalances }) },
}));

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof import('react')>('react')),
  useCallback: (callback: unknown) => callback,
  useRef: (initialValue: unknown) => ({ current: initialValue }),
}));

vi.mock('./pendingTransactionResolution', () => ({
  resolveTrackedTransaction: vi.fn(),
}));

vi.mock('@/resources/transactions/transaction', () => ({
  fetchRawTransaction: vi.fn(),
}));

vi.mock('@/features/config/hooks/experimentalHooks', () => ({}));
vi.mock('@/features/config/stores/experimentalConfigStore', () => ({
  getExperimentalFlag: vi.fn(() => false),
}));

vi.mock('@/redux/store', () => ({
  default: {
    getState: () => ({
      settings: {
        nativeCurrency: 'ETH',
      },
    }),
  },
}));

vi.mock('@/state/swaps/swapsStore', () => ({
  useSwapsStore: {
    getState: () => ({
      preferredNetwork: undefined,
    }),
  },
}));

vi.mock('@/state/assets/userAssetsStoreManager', () => {
  const cachedStore = { getState: () => ({ userAssets: new Map() }) };
  const state = { address: '0x123', cachedStore, currency: 'ETH' as const };

  return {
    userAssetsStoreManager: Object.assign((selector: (storeState: typeof state) => unknown) => selector(state), {
      getState: () => state,
      setState: (nextState: Partial<typeof state>) => Object.assign(state, nextState),
      subscribe: vi.fn(),
    }),
  };
});

vi.mock('@/state/wallets/walletsStore', () => ({
  getAccountAddress: () => '0x123',
  useAccountAddress: () => '0x123',
  useWalletsStore: {
    getState: () => ({
      accountAddress: '0x123',
    }),
    subscribe: vi.fn(),
  },
}));

vi.mock('@/parsers/transactions', () => ({
  convertNewTransactionToRainbowTransaction: vi.fn(),
}));

vi.mock('@/state/nonces', () => ({
  nonceActions: {
    getNonce: vi.fn(),
    setNonce: vi.fn(),
  },
}));

vi.mock('@/resources/transactions/consolidatedTransactions', () => ({
  consolidatedTransactionsQueryKey: (params: unknown) => ['consolidatedTransactions', params],
}));

vi.mock('@/features/network/stores/backendNetworksStore', () => {
  const chainIds = [1, 10, 8453];
  const state = {
    getSupportedChainIds: () => chainIds,
    getSupportedMainnetChainIds: () => [...chainIds, 137],
    getTransactionsSupportedChainIds: () => chainIds,
    getSupportedPositionsChainIds: () => chainIds,
  };

  return {
    backendNetworksActions: state,
    useBackendNetworksStore: { getState: () => state, subscribe: () => () => undefined },
  };
});

vi.mock('@/analytics', () => ({
  analytics: {
    track: vi.fn(),
  },
}));

vi.mock('@/utils/ethereumUtils', () => ({
  getUniqueId: (address: string, chainId: number) => `${address}_${chainId}`,
}));

const TEST_ADDRESS: Address = '0x123';
const TEST_CURRENCY = 'ETH';

type ConfirmedManagedTransaction = Omit<PendingTransaction, 'status' | 'title'> & {
  status: TransactionStatus.confirmed;
  title: 'swap.confirmed';
};

describe('watchPendingTransaction', () => {
  const mockResolveTrackedTransaction = vi.mocked(resolveTrackedTransaction);
  const mockFetchRawTransaction = vi.mocked(fetchRawTransaction);
  let refetchQueriesSpy: MockInstance<typeof queryClient.refetchQueries>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    queryClient.clear();
    resetStores();

    refetchQueriesSpy = vi.spyOn(queryClient, 'refetchQueries').mockImplementation(async () => undefined);
  });

  afterEach(() => {
    refetchQueriesSpy.mockRestore();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('polls caller-supplied transactions one at a time in round-robin order', async () => {
    const firstTransaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });
    const secondTransaction = buildManagedPendingTransaction({ hash: 'execution-2', relayExecutionId: 'execution-2' });
    const watch = useWatchPendingTransactions({ address: TEST_ADDRESS });

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [secondTransaction, firstTransaction],
    });
    mockResolveTrackedTransaction
      .mockResolvedValueOnce({ kind: 'pending', transaction: firstTransaction })
      .mockResolvedValueOnce({ kind: 'pending', transaction: secondTransaction });

    await watch([firstTransaction, secondTransaction], new AbortController());
    await watch([firstTransaction, secondTransaction], new AbortController());

    expect(mockResolveTrackedTransaction).toHaveBeenCalledTimes(2);
    expect(mockResolveTrackedTransaction).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        transaction: firstTransaction,
      })
    );
    expect(mockResolveTrackedTransaction).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        transaction: secondTransaction,
      })
    );
  });

  it('keeps unsettled overlays and retains newly settled overlays until history indexes them', async () => {
    const stillPendingTransaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });
    const confirmedPendingTransaction = buildManagedPendingTransaction({ hash: 'execution-2', relayExecutionId: 'execution-2' });
    const confirmedTransaction: SettledTransaction = {
      ...confirmedPendingTransaction,
      changes: [
        {
          asset: buildChangedAsset({
            address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            chainId: 8453,
            name: 'Token A',
            symbol: 'TKNA',
          }),
          direction: TransactionDirection.OUT,
        },
        {
          asset: buildChangedAsset({
            address: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
            chainId: 8453,
            name: 'Token B',
            symbol: 'TKNB',
          }),
          direction: TransactionDirection.IN,
        },
      ],
      hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      status: TransactionStatus.confirmed,
      title: 'swap.confirmed',
    };

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [stillPendingTransaction, confirmedPendingTransaction],
    });
    mockResolveTrackedTransaction.mockResolvedValue({
      kind: 'settled',
      transaction: confirmedTransaction,
    });

    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: confirmedPendingTransaction,
    });
    await flushBackgroundSync();

    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([
      stillPendingTransaction,
      confirmedTransaction,
    ]);
    expect(Object.values(useRainbowToastsStore.getState().toasts)).toHaveLength(1);
    expect(Object.values(useRainbowToastsStore.getState().toasts)[0]?.transaction).toEqual(confirmedTransaction);
    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toEqual([
      expect.objectContaining({
        transaction: expect.objectContaining({
          chainId: 8453,
          changes: confirmedTransaction.changes,
          hash: confirmedTransaction.hash,
          type: 'swap',
        }),
      }),
    ]);
    expect(refetchQueriesSpy).toHaveBeenCalledWith({
      queryKey: [
        'consolidatedTransactions',
        {
          address: TEST_ADDRESS,
          chainIds: backendNetworksActions.getTransactionsSupportedChainIds(),
          currency: TEST_CURRENCY,
        },
      ],
      type: 'all',
    });
  });

  it('preserves transactions added while a poll is in flight', async () => {
    const firstTransaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });
    const secondTransaction = buildManagedPendingTransaction({ hash: 'execution-2', relayExecutionId: 'execution-2' });
    const confirmedTransaction: SettledTransaction = {
      ...firstTransaction,
      hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      status: TransactionStatus.confirmed,
      title: 'swap.confirmed',
    };
    const resolution = createDeferred<Awaited<ReturnType<typeof resolveTrackedTransaction>>>();

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [firstTransaction],
    });
    mockResolveTrackedTransaction.mockImplementation(() => resolution.promise);

    const watchPromise = watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: firstTransaction,
    });

    pendingTransactionsActions.addPendingTransaction({
      address: TEST_ADDRESS,
      pendingTransaction: secondTransaction,
    });
    resolution.resolve({ kind: 'settled', transaction: confirmedTransaction });
    await watchPromise;

    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([confirmedTransaction, secondTransaction]);
  });

  it('ignores a stale result after the polled transaction is replaced', async () => {
    const transaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });
    const replacement: PendingTransaction = {
      ...transaction,
      description: 'newer local state',
    };
    const confirmedTransaction: SettledTransaction = {
      ...transaction,
      hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      status: TransactionStatus.confirmed,
      title: 'swap.confirmed',
    };
    const resolution = createDeferred<Awaited<ReturnType<typeof resolveTrackedTransaction>>>();

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [transaction],
    });
    mockResolveTrackedTransaction.mockImplementation(() => resolution.promise);

    const watchPromise = watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction,
    });

    pendingTransactionsActions.addPendingTransaction({
      address: TEST_ADDRESS,
      pendingTransaction: replacement,
    });
    resolution.resolve({ kind: 'settled', transaction: confirmedTransaction });
    await watchPromise;

    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([replacement]);
    expect(Object.values(useRainbowToastsStore.getState().toasts)).toHaveLength(1);
    expect(Object.values(useRainbowToastsStore.getState().toasts)[0]?.transaction).toBe(replacement);
  });

  it('leaves overlays unchanged when resolution fails', async () => {
    const transaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });
    const error = new Error('rate limited');

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [transaction],
    });
    mockResolveTrackedTransaction.mockRejectedValue(error);

    await expect(
      watchPendingTransaction({
        abortController: new AbortController(),
        address: TEST_ADDRESS,
        currency: TEST_CURRENCY,
        transaction,
      })
    ).rejects.toBe(error);

    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([transaction]);
    expect(Object.values(useRainbowToastsStore.getState().toasts)).toHaveLength(0);
  });

  it('drops settled overlays once history includes them', async () => {
    const pendingTransaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });
    const settledTransaction: SettledTransaction = {
      ...pendingTransaction,
      hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      status: TransactionStatus.confirmed,
      title: 'swap.confirmed',
    };

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [pendingTransaction],
    });
    mockResolveTrackedTransaction.mockResolvedValue({
      kind: 'settled',
      transaction: settledTransaction,
    });
    refetchQueriesSpy.mockImplementation(async () => {
      queryClient.setQueryData(
        [
          'consolidatedTransactions',
          {
            address: TEST_ADDRESS,
            chainIds: backendNetworksActions.getTransactionsSupportedChainIds(),
            currency: TEST_CURRENCY,
          },
        ],
        {
          pages: [
            {
              transactions: [settledTransaction],
            },
          ],
        }
      );
    });

    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingTransaction,
    });
    await flushBackgroundSync();

    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([]);
  });

  it('keeps existing settled overlays visible while only pending transactions are watched', async () => {
    const settledOverlay = buildManagedConfirmedTransaction({
      hash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      relayExecutionId: 'execution-settled',
    });
    const pendingTransaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [settledOverlay, pendingTransaction],
    });
    mockResolveTrackedTransaction.mockResolvedValue({
      kind: 'pending',
      transaction: pendingTransaction,
    });

    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingTransaction,
    });

    expect(mockResolveTrackedTransaction).toHaveBeenCalledTimes(1);
    expect(mockResolveTrackedTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        address: TEST_ADDRESS,
        currency: TEST_CURRENCY,
        transaction: pendingTransaction,
      })
    );
    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([settledOverlay, pendingTransaction]);
  });

  it('syncs managed destination history after a confirmed transition', async () => {
    const pendingTransaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });
    const settledTransaction: SettledTransaction = {
      ...pendingTransaction,
      hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      changes: [
        {
          asset: buildChangedAsset({
            address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            chainId: 8453,
            name: 'Token A',
            symbol: 'TKNA',
          }),
          direction: TransactionDirection.OUT,
        },
        {
          asset: buildChangedAsset({
            address: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
            chainId: 10,
            name: 'Token B',
            symbol: 'TKNB',
          }),
          direction: TransactionDirection.IN,
        },
      ],
      swap: {
        fromChainId: 8453,
        isBridge: false,
        toChainId: 10,
        type: SwapType.crossChain,
      },
      status: TransactionStatus.confirmed,
      title: 'swap.confirmed',
    };
    const relayStatus = {
      status: RelayExecutionStatus.Confirmed,
      updatedAtMs: 0,
      onchain: {
        type: 'crosschain' as const,
        origin: {
          chainId: 8453,
          txHashes: ['0x1111111111111111111111111111111111111111111111111111111111111111' as const],
        },
        destination: {
          chainId: 10,
          txHashes: ['0x2222222222222222222222222222222222222222222222222222222222222222' as const],
        },
      },
    };

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [pendingTransaction],
    });
    mockResolveTrackedTransaction.mockResolvedValue({
      kind: 'settled',
      relayStatus,
      transaction: settledTransaction,
    });

    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingTransaction,
    });
    await flushBackgroundSync();

    expect(mockFetchRawTransaction).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        address: TEST_ADDRESS,
        chainId: 8453,
        currency: TEST_CURRENCY,
        hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      })
    );
    expect(mockFetchRawTransaction).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        address: TEST_ADDRESS,
        chainId: 10,
        currency: TEST_CURRENCY,
        hash: '0x2222222222222222222222222222222222222222222222222222222222222222',
      })
    );
  });

  it('does not queue balance watching for failed transactions', async () => {
    const pendingTransaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });
    const failedTransaction: SettledTransaction = {
      ...pendingTransaction,
      status: TransactionStatus.failed,
      title: 'swap.failed',
    };

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [pendingTransaction],
    });
    mockResolveTrackedTransaction.mockResolvedValue({
      kind: 'settled',
      transaction: failedTransaction,
    });

    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingTransaction,
    });

    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([]);
    expect(Object.values(useRainbowToastsStore.getState().toasts)).toHaveLength(1);
    expect(Object.values(useRainbowToastsStore.getState().toasts)[0]?.transaction).toEqual(failedTransaction);
    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toBeUndefined();
    expect(refetchQueriesSpy).not.toHaveBeenCalled();
  });

  it('updates the local overlay before managed history sync finishes', async () => {
    const originHash: `0x${string}` = '0x1111111111111111111111111111111111111111111111111111111111111111';
    const pendingTransaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });
    const confirmedTransaction: SettledTransaction = {
      ...pendingTransaction,
      hash: originHash,
      status: TransactionStatus.confirmed,
      title: 'swap.confirmed',
    };
    const relayFetch = createDeferred<RainbowTransaction | null>();

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [pendingTransaction],
    });
    mockResolveTrackedTransaction.mockResolvedValue({
      kind: 'settled',
      relayStatus: {
        status: RelayExecutionStatus.Confirmed,
        updatedAtMs: 0,
        onchain: {
          type: 'singlechain',
          origin: {
            chainId: 8453,
            txHashes: [originHash],
          },
        },
      },
      transaction: confirmedTransaction,
    });
    mockFetchRawTransaction.mockImplementation(() => relayFetch.promise);

    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingTransaction,
    });

    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([confirmedTransaction]);
    expect(Object.values(useRainbowToastsStore.getState().toasts)[0]?.transaction).toEqual(confirmedTransaction);
    expect(refetchQueriesSpy).not.toHaveBeenCalled();

    relayFetch.resolve(null);
    await flushBackgroundSync();

    expect(refetchQueriesSpy).toHaveBeenCalledTimes(1);
  });

  it.each([1399811149, 8453])('settles a v2 entry on chain %s without transaction-history endpoints', async chainId => {
    const pendingTransaction: PendingTransaction = {
      ...buildManagedPendingTransaction({ hash: 'v2-execution', relayExecutionId: 'v2-execution' }),
      chainId,
      to: 'solana-owner',
      changes: [
        { asset: buildChangedAsset({ address: 'eth', chainId, name: 'Source', symbol: 'SRC' }), direction: TransactionDirection.OUT },
      ],
      relayV2: { status: 'SUBMISSION_UNCERTAIN', expiresAtMs: Date.now() + 60000 },
    };
    const confirmedTransaction: SettledTransaction = {
      ...pendingTransaction,
      hash: 'AbCdEfGh'.repeat(11),
      status: TransactionStatus.confirmed,
      title: 'swap.confirmed',
    };
    pendingTransactionsActions.addPendingTransaction({ address: TEST_ADDRESS, pendingTransaction });
    mockResolveTrackedTransaction.mockResolvedValue({ kind: 'settled', transaction: confirmedTransaction });
    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingTransaction,
    });
    await flushBackgroundSync();
    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([confirmedTransaction]);
    expect(Object.values(useRainbowToastsStore.getState().toasts)[0]?.transaction).toEqual(confirmedTransaction);
    expect(mockRefreshSolanaBalances).toHaveBeenCalledTimes(1);
    expect(mockFetchRawTransaction).not.toHaveBeenCalled();
    expect(refetchQueriesSpy).not.toHaveBeenCalled();
    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS] ?? []).toHaveLength(chainId === 1399811149 ? 0 : 1);
  });

  it.each([
    ['keeps', 'a refunded Solana-source swap with a signature', 1399811149, RelayV2ExecutionStatus.Reverted, 'AbCdEfGh'.repeat(11)],
    ['keeps', 'a failed Solana-source swap with a signature', 1399811149, RelayV2ExecutionStatus.Failed, 'AbCdEfGh'.repeat(11)],
    ['drops', 'a Solana-source swap that never reached the chain', 1399811149, RelayV2ExecutionStatus.Failed, 'v2-execution'],
    ['drops', 'a failed EVM-source swap that backend history can restore', 8453, RelayV2ExecutionStatus.Failed, '0xsource'],
  ])('%s %s', async (outcome, _, chainId, status, hash) => {
    const pendingTransaction: PendingTransaction = {
      ...buildManagedPendingTransaction({ hash, relayExecutionId: 'v2-execution' }),
      chainId,
      relayV2: { status: 'SUBMISSION_UNCERTAIN', expiresAtMs: Date.now() + 60000 },
    };
    if (!isRelayV2Transaction(pendingTransaction)) throw new Error('Expected a v2 transaction');
    const failedTransaction: SettledTransaction = {
      ...applyRelayV2Status(pendingTransaction, { status }),
      status: TransactionStatus.failed,
    };
    pendingTransactionsActions.addPendingTransaction({ address: TEST_ADDRESS, pendingTransaction });
    mockResolveTrackedTransaction.mockResolvedValue({ kind: 'settled', transaction: failedTransaction });
    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingTransaction,
    });
    await flushBackgroundSync();

    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual(
      outcome === 'keeps' ? [failedTransaction] : []
    );
    expect(Object.values(useRainbowToastsStore.getState().toasts)[0]?.transaction).toEqual(failedTransaction);
    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toBeUndefined();
  });

  it('refreshes both sides of a Solana-to-EVM settlement without querying Solana through the EVM endpoint', async () => {
    const evmAsset = buildChangedAsset({ address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', chainId: 1, name: 'Token', symbol: 'TKN' });
    const pendingTransaction: PendingTransaction = {
      ...buildManagedPendingTransaction({ hash: 'v2-execution', relayExecutionId: 'v2-execution' }),
      chainId: 1399811149,
      from: 'solana-owner',
      to: TEST_ADDRESS,
      changes: [
        {
          asset: buildChangedAsset({
            address: NATIVE_SOL_ADDRESS,
            chainId: 1399811149,
            name: 'Solana',
            symbol: 'SOL',
          }),
          direction: TransactionDirection.OUT,
        },
        { asset: evmAsset, direction: TransactionDirection.IN },
      ],
      relayV2: { status: 'SUBMISSION_UNCERTAIN', expiresAtMs: Date.now() + 60000 },
    };
    const confirmedTransaction: SettledTransaction = { ...pendingTransaction, status: TransactionStatus.confirmed };
    pendingTransactionsActions.addPendingTransaction({ address: TEST_ADDRESS, pendingTransaction });
    mockResolveTrackedTransaction.mockResolvedValue({ kind: 'settled', transaction: confirmedTransaction });
    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingTransaction,
    });
    const watched = useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS];
    expect(watched).toHaveLength(1);
    expect(watched[0].transaction).toMatchObject({
      chainId: 1,
      asset: evmAsset,
      changes: [{ asset: evmAsset, direction: TransactionDirection.IN }],
    });
    expect(mockRefreshSolanaBalances).toHaveBeenCalledTimes(1);
    expect(mockFetchRawTransaction).not.toHaveBeenCalled();
    expect(refetchQueriesSpy).not.toHaveBeenCalled();
  });

  it('retains a v2 swap when a v1 settlement refreshes history containing only its source hash', async () => {
    const localV2: RainbowTransaction = {
      ...buildManagedConfirmedTransaction({ hash: '0xsource', relayExecutionId: 'v2-id' }),
      relayV2: { status: 'SUBMISSION_UNCERTAIN', expiresAtMs: Date.now() + 60000 },
    };
    const pendingV1 = buildManagedPendingTransaction({ hash: 'v1-id', relayExecutionId: 'v1-id' });
    const confirmedV1 = buildManagedConfirmedTransaction({ hash: '0xv1', relayExecutionId: 'v1-id' });
    pendingTransactionsActions.setPendingTransactions({ address: TEST_ADDRESS, pendingTransactions: [localV2, pendingV1] });
    queryClient.setQueryData(
      [
        'consolidatedTransactions',
        { address: TEST_ADDRESS, currency: TEST_CURRENCY, chainIds: backendNetworksActions.getTransactionsSupportedChainIds() },
      ],
      { pages: [{ transactions: [{ ...localV2, relayV2: undefined }, confirmedV1] }] }
    );
    mockResolveTrackedTransaction.mockResolvedValue({ kind: 'settled', transaction: confirmedV1 });
    await watchPendingTransaction({
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingV1,
      abortController: new AbortController(),
    });
    await flushBackgroundSync();
    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([localV2]);
  });

  it.each(['send', 'swap'] as const)('watches a partial %s against the pre-transaction wallet balance', async type => {
    const wallet = buildChangedAsset({
      address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      chainId: 8453,
      name: 'Token',
      symbol: 'TKN',
    });
    // Backend records and stored swaps both carry the transaction amount in the asset balance.
    const moved = { ...wallet, balance: { amount: '0.25', display: '0.25 TKN' } };
    const changes = [{ asset: moved, direction: TransactionDirection.OUT, value: '250000000000000000' }];
    const pendingTransaction: PendingTransaction = {
      asset: type === 'send' ? wallet : moved,
      chainId: 8453,
      changes: type === 'send' ? undefined : changes,
      from: TEST_ADDRESS,
      hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      network: 'Base',
      nonce: 7,
      preTransactionBalances: { [wallet.uniqueId]: '1' },
      status: TransactionStatus.pending,
      title: `${type}.pending`,
      to: null,
      type,
    };
    pendingTransactionsActions.addPendingTransaction({ address: TEST_ADDRESS, pendingTransaction });
    mockResolveTrackedTransaction.mockResolvedValue({
      kind: 'settled',
      transaction: {
        ...pendingTransaction,
        asset: moved,
        changes,
        preTransactionBalances: type === 'send' ? undefined : pendingTransaction.preTransactionBalances,
        status: TransactionStatus.confirmed,
      },
    });
    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingTransaction,
    });

    const [watched] = useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS];
    expect(watched.baselineQuantitiesByAssetId).toEqual({ [wallet.uniqueId]: '1000000000000000000' });
  });

  it('drops a confirmed managed overlay immediately when relay provides no onchain hash', async () => {
    const pendingTransaction = buildManagedPendingTransaction({ hash: 'execution-1', relayExecutionId: 'execution-1' });
    const confirmedTransaction: SettledTransaction = {
      ...pendingTransaction,
      status: TransactionStatus.confirmed,
      title: 'swap.confirmed',
    };

    pendingTransactionsActions.setPendingTransactions({
      address: TEST_ADDRESS,
      pendingTransactions: [pendingTransaction],
    });
    mockResolveTrackedTransaction.mockResolvedValue({
      kind: 'settled',
      relayStatus: {
        status: RelayExecutionStatus.Confirmed,
        updatedAtMs: 0,
      },
      transaction: confirmedTransaction,
    });

    await watchPendingTransaction({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: TEST_CURRENCY,
      transaction: pendingTransaction,
    });
    await flushBackgroundSync();

    expect(usePendingTransactionsStore.getState().pendingTransactions[TEST_ADDRESS]).toEqual([]);
    expect(Object.values(useRainbowToastsStore.getState().toasts)[0]?.transaction).toEqual(confirmedTransaction);
    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toEqual([
      expect.objectContaining({
        transaction: expect.objectContaining({
          hash: confirmedTransaction.hash,
          type: confirmedTransaction.type,
        }),
      }),
    ]);
    expect(mockFetchRawTransaction).not.toHaveBeenCalled();
    expect(refetchQueriesSpy).not.toHaveBeenCalled();
  });
});

function resetStores() {
  pendingTransactionsActions.clearPendingTransactions();
  useAssetUpdatesStore.setState({ watchedTransactions: {} });
  useRainbowToastsStore.setState({
    isShowingTransactionDetails: false,
    pendingRemoveToastIds: [],
    showExpanded: false,
    toasts: {},
  });
}

function buildManagedPendingTransaction({ hash, relayExecutionId }: { hash: string; relayExecutionId: string }): PendingTransaction {
  return {
    asset: null,
    chainId: 8453,
    from: null,
    hash,
    network: 'Base',
    nonce: 7,
    relayExecutionId,
    status: TransactionStatus.pending,
    title: 'swap.pending',
    to: null,
    type: 'swap',
  };
}

function buildManagedConfirmedTransaction({
  hash,
  relayExecutionId,
}: {
  hash: string;
  relayExecutionId: string;
}): ConfirmedManagedTransaction {
  return {
    ...buildManagedPendingTransaction({ hash, relayExecutionId }),
    status: TransactionStatus.confirmed,
    title: 'swap.confirmed',
  };
}

function buildChangedAsset({
  address,
  chainId,
  name,
  symbol,
}: {
  address: ParsedAddressAsset['address'];
  chainId: ParsedAddressAsset['chainId'];
  name: string;
  symbol: string;
}): ParsedAddressAsset {
  return {
    address,
    chainId,
    decimals: 18,
    name,
    network: 'Base',
    symbol,
    uniqueId: `${address}_${chainId}`,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });

  return { promise, resolve };
}

async function flushBackgroundSync(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}
