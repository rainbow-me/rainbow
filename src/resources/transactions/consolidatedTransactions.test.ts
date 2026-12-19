import { InfiniteQueryObserver, QueryObserver, useInfiniteQuery } from '@tanstack/react-query';
import { persistQueryClientRestore, persistQueryClientSave, persistQueryClientSubscribe } from '@tanstack/react-query-persist-client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { time } from '@/framework/core/utils/time';
import { parseTransaction } from '@/parsers/transactions';
import { persistOptions, queryClient } from '@/react-query/queryClient';

import { consolidatedTransactionsQueryKey, useConsolidatedTransactions } from './consolidatedTransactions';

const mocks = vi.hoisted(() => ({ get: vi.fn(), persisted: undefined as unknown, chainIds: [1] }));
vi.mock('@tanstack/react-query', async importOriginal => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useInfiniteQuery: vi.fn(),
}));
vi.mock('@/storage/legacy', () => ({
  REACT_QUERY_STORAGE_ID: 'test-query-cache',
  queryStorage: {
    set: (_key: unknown, value: unknown) => {
      mocks.persisted = structuredClone(value);
    },
    get: async () => mocks.persisted,
    remove: () => {
      mocks.persisted = undefined;
    },
  },
}));
vi.mock('@/env', () => ({ IS_TEST: false, IS_DEV: false, IS_PROD: false, IS_STORE_INSTALL: false }));
vi.mock('./anvil', () => ({ anvilChain: { id: 1337 }, anvilConfirmedTransactions: [] }));
vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({ get: mocks.get }) }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  backendNetworksActions: { getTransactionsSupportedChainIds: () => mocks.chainIds, getChainsIdByName: () => ({ ethereum: 1 }) },
}));
vi.mock('@/parsers/transactions', () => ({ parseTransaction: vi.fn(tx => tx) }));

const args = { address: '0x123', currency: 'USD', chainIds: [1] } as const;
const cached = { pages: [{ transactions: [{ hash: '0xabc' }] }], pageParams: [undefined] };
const cleanup: (() => void)[] = [];

function options(address = args.address as string, currency: 'USD' | 'EUR' = 'USD') {
  // eslint-disable-next-line react-hooks/rules-of-hooks -- Capture hook options for the real observer; useInfiniteQuery is mocked.
  useConsolidatedTransactions({ address, currency });
  const call = vi.mocked(useInfiniteQuery).mock.lastCall;
  if (!call) throw new Error('Missing Activity query options');
  const [queryKey, queryFn, config] = call;
  return { ...config, queryKey, queryFn, retry: false };
}

function observe(address?: string, currency?: 'USD' | 'EUR') {
  const observer = new InfiniteQueryObserver(queryClient, options(address, currency));
  const unsubscribe = observer.subscribe(() => undefined);
  cleanup.push(unsubscribe);
  return { observer, unsubscribe };
}

const key = () => consolidatedTransactionsQueryKey({ ...args, chainIds: [...args.chainIds] });
const persistence = { ...persistOptions, queryClient };

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  queryClient.clear();
  mocks.persisted = undefined;
  mocks.chainIds = [1];
  mocks.get.mockImplementation(() => new Promise(() => undefined));
  vi.mocked(parseTransaction).mockImplementation(tx => tx as unknown as ReturnType<typeof parseTransaction>);
});

afterEach(() => {
  cleanup.splice(0).forEach(unsubscribe => unsubscribe());
  queryClient.clear();
  vi.clearAllTimers();
  vi.useRealTimers();
});

it('reopens cached Activity after inactivity while refreshing, without retaining unrelated queries', async () => {
  cleanup.push(persistQueryClientSubscribe(persistence));
  queryClient.setQueryData(key(), cached);
  queryClient.setQueryData(['unrelated'], 'temporary');
  const other = new QueryObserver(queryClient, { queryKey: ['unrelated'], enabled: false });
  other.subscribe(() => undefined)();
  const { unsubscribe } = observe();
  unsubscribe();
  await vi.advanceTimersByTimeAsync(time.minutes(6));

  expect(queryClient.getQueryData(key())).toEqual(cached);
  expect(queryClient.getQueryData(['unrelated'])).toBeUndefined();
  const updated = [{ hash: '0xdef', network: 'ethereum' }];
  mocks.get.mockResolvedValue({ data: { result: updated } });
  const { observer } = observe();
  expect(observer.getCurrentResult()).toMatchObject({ data: cached, isLoading: false, isFetching: true });
  expect(mocks.persisted).toMatchObject({
    clientState: { queries: [expect.objectContaining({ state: expect.objectContaining({ data: cached }) })] },
  });
  await observer.refetch();
  expect(observer.getCurrentResult().data).toMatchObject({ pages: [{ transactions: updated }] });
});

it('keeps restored Activity before its first observer mounts after a restart', async () => {
  queryClient.setQueryData(key(), cached);
  await persistQueryClientSave(persistence);
  await vi.advanceTimersByTimeAsync(time.seconds(8));
  queryClient.clear();
  await persistQueryClientRestore(persistence);
  await vi.advanceTimersByTimeAsync(time.minutes(6));

  expect(queryClient.getQueryData(key())).toEqual(cached);
  expect(observe().observer.getCurrentResult()).toMatchObject({ data: cached, isLoading: false, isFetching: true });
});

it.each(['request', 'parsing'])('preserves cached pages when a %s fails, then accepts a successful empty refresh', async failure => {
  queryClient.setQueryData(key(), cached);
  const error = new Error('refresh failed');
  mocks.get.mockResolvedValue({ data: { result: [{ hash: '0xdef', network: 'ethereum' }] } });
  if (failure === 'request') mocks.get.mockRejectedValue(error);
  else
    vi.mocked(parseTransaction).mockImplementation(() => {
      throw error;
    });

  await expect(queryClient.fetchInfiniteQuery({ ...options(), staleTime: 0 })).rejects.toBe(error);
  expect(queryClient.getQueryData(key())).toEqual(cached);
  expect(queryClient.getQueryState(key())?.status).toBe('error');

  mocks.get.mockResolvedValue({ data: { result: [] } });
  await queryClient.fetchInfiniteQuery({ ...options(), staleTime: 0 });
  expect(queryClient.getQueryData(key())).toMatchObject({ pages: [{ transactions: [] }] });
});

it('separates account, currency and network caches and reuses a cached empty result', () => {
  queryClient.setQueryData(key(), cached);
  const { observer } = observe();
  observer.setOptions(options('0x456'));
  expect(observer.getCurrentResult()).toMatchObject({ data: undefined, isLoading: true });
  observer.setOptions(options(args.address, 'EUR'));
  expect(observer.getCurrentResult()).toMatchObject({ data: undefined, isLoading: true });
  mocks.chainIds = [8453];
  observer.setOptions(options());
  expect(observer.getCurrentResult()).toMatchObject({ data: undefined, isLoading: true });
  mocks.chainIds = [1];
  observer.setOptions(options());
  expect(observer.getCurrentResult()).toMatchObject({ data: cached, isLoading: false });

  const empty = { pages: [{ transactions: [] }], pageParams: [undefined] };
  queryClient.setQueryData(consolidatedTransactionsQueryKey({ ...args, address: '0x456', chainIds: [1] }), empty);
  observer.setOptions(options('0x456'));
  expect(observer.getCurrentResult()).toMatchObject({ data: empty, isLoading: false });
});

it('still expires an old persisted snapshot', async () => {
  queryClient.setQueryData(key(), cached);
  await persistQueryClientSave(persistence);
  await vi.advanceTimersByTimeAsync(time.seconds(8));
  queryClient.clear();
  await vi.advanceTimersByTimeAsync(time.weeks(4) + 1);
  await persistQueryClientRestore(persistence);
  expect(queryClient.getQueryData(key())).toBeUndefined();
  expect(mocks.persisted).toBeUndefined();
  expect(observe().observer.getCurrentResult().isLoading).toBe(true);
});
