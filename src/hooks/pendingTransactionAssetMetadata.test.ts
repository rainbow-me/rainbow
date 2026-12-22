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
vi.mock('@/env', () => ({ IS_TEST: false, IS_DEV: false, IS_PROD: false, IS_STORE_INSTALL: false, RPC_PROXY_API_KEY: undefined }));
vi.mock('@/analytics', () => ({ analytics: { track: vi.fn() } }));
vi.mock('@/features/delegation/utils/relayService', () => ({ relayService: { getStatus: vi.fn() } }));
vi.mock('@/features/cash/utils/mockCashTransactionByHash', () => ({ getMockCashTransactionByHash: vi.fn() }));
vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({ get: mocks.get }) }));
vi.mock('@/components/rainbow-toast/useRainbowToastsStore', () => ({ rainbowToastsActions: { handleTransaction: mocks.toast } }));
vi.mock('@/state/assetUpdates/assetUpdates', () => ({ useAssetUpdatesStore: { getState: () => ({ addWatchedTransactions: vi.fn() }) } }));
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

function response(status: TransactionStatus = TransactionStatus.confirmed) {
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
        {
          asset: { assetCode: ASSET_CODE, decimals: 6, name: 'USD Coin', symbol: 'USDC', network: 'linea' },
          quantity: '2220000',
          direction: 'out',
        },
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
  mocks.get.mockResolvedValue({ data: response() });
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

it.each(['bridge', 'send', 'contract_interaction', 'cancel'] as const)(
  'replaces a confirmed %s overlay with indexed history',
  async type => {
    pending = { ...pending, type, title: `${type}.pending` };
    if (type === 'contract_interaction') {
      if (!pending.asset) throw new Error('Missing fixture asset');
      pending = {
        ...pending,
        value: '0',
        changes: undefined,
        asset: {
          ...pending.asset,
          address: 'eth',
          uniqueId: 'eth_59144',
          symbol: 'ETH',
          name: 'Ether',
          decimals: 18,
          isNativeAsset: true,
        },
      };
    }
    usePendingTransactionsStore.getState().setPendingTransactions({ address: ADDRESS, pendingTransactions: [pending] });
    const data = response();
    if (type === 'contract_interaction' || type === 'cancel') {
      data.result.meta = { type: 'contract_interaction', action: 'Contract interaction' };
      data.result.changes = [];
    }
    mocks.get.mockResolvedValue({ data });
    vi.spyOn(queryClient, 'refetchQueries').mockImplementation(async () => {
      const indexed = await fetchRawTransaction(fetchArgs);
      if (!indexed) throw new Error('Missing history fixture');
      mocks.history = [indexed];
      queryClient.setQueryData(
        consolidatedTransactionsQueryKey({
          address: ADDRESS,
          currency: 'USD',
          chainIds: backendNetworksActions.getTransactionsSupportedChainIds(),
        }),
        { pages: [{ transactions: mocks.history }] }
      );
    });

    await watchPendingTransaction({ ...fetchArgs, transaction: pending, abortController: new AbortController() });
    await vi.waitFor(() => expect(mocks.history).toHaveLength(1));
    await Promise.resolve();

    expect(mocks.history[0].status).toBe(TransactionStatus.confirmed);
    expect(useAccountTransactions().transactions).toEqual(mocks.history);
    expect(usePendingTransactionsStore.getState().pendingTransactions[ADDRESS]).toEqual([]);
    const hasNoTransfers = type === 'contract_interaction' || type === 'cancel';
    expect(mocks.history[0].changes).toHaveLength(hasNoTransfers ? 0 : 1);
    expect(mocks.history[0].asset?.address).toBe(hasNoTransfers ? undefined : ASSET_CODE);
  }
);

it.each([TransactionStatus.pending, TransactionStatus.failed])('preserves backend %s status', async status => {
  mocks.get.mockResolvedValue({ data: response(status) });
  vi.spyOn(queryClient, 'refetchQueries').mockResolvedValue();
  await watchPendingTransaction({ ...fetchArgs, transaction: pending, abortController: new AbortController() });
  expect(usePendingTransactionsStore.getState().getPendingTransactions(ADDRESS)).toHaveLength(status === TransactionStatus.pending ? 1 : 0);
  expect(mocks.toast.mock.calls.map(([transaction]) => transaction.status)).toEqual(status === TransactionStatus.failed ? [status] : []);
});

it('does not turn a failed lookup into confirmation', async () => {
  const error = new Error('network unavailable');
  mocks.get.mockRejectedValue(error);
  await expect(watchPendingTransaction({ ...fetchArgs, transaction: pending, abortController: new AbortController() })).rejects.toBe(error);
  expect(usePendingTransactionsStore.getState().getPendingTransactions(ADDRESS)).toEqual([pending]);
});

it.each([undefined, null, ''])('keeps the history page when assetCode is %s', async assetCode => {
  const { consolidatedTransactionsQueryFunction, consolidatedTransactionsQueryKey: historyKey } = await vi.importActual<
    typeof import('@/resources/transactions/consolidatedTransactions')
  >('@/resources/transactions/consolidatedTransactions');
  const unidentified = response().result;
  Object.assign(unidentified.changes[0].asset, { assetCode });
  const valid = { ...response().result, hash: `0x${'b'.repeat(64)}` };
  mocks.get.mockResolvedValue({ data: { result: [unidentified, valid] } });

  const page = await consolidatedTransactionsQueryFunction({
    queryKey: historyKey({ address: ADDRESS, currency: 'USD', chainIds: [59144] }),
  } as Parameters<typeof consolidatedTransactionsQueryFunction>[0]);

  expect(page.transactions).toHaveLength(2);
  expect(page.transactions[0].changes).toHaveLength(1);
  expect(page.transactions[0].asset).toMatchObject({ address: '', uniqueId: '_59144', name: 'USD Coin', symbol: 'USDC' });
  expect(page.transactions[0].changes?.[0]?.asset.balance?.amount).toBe('2.22');
  expect(page.transactions[1].asset).toMatchObject({ address: ASSET_CODE, uniqueId: `${ASSET_CODE.toLowerCase()}_59144` });
});
