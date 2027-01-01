import type { Address } from 'viem';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ParsedSearchAsset } from '@/__swaps__/types/assets';
import { analytics } from '@/analytics';
import { event } from '@/analytics/event';
import { getUniqueId } from '@/entities/assetId';
import { TransactionDirection } from '@/entities/transactions';
import { usePositionsStore } from '@/features/positions/stores/positionsStore';
import { useRewardsBalanceStore } from '@/features/rnbw-rewards/stores/rewardsBalanceStore';
import { logger, RainbowError } from '@/logger';
import { invalidateAddressNftsQueries } from '@/resources/nfts';
import { type UserAsset } from '@/state/assets/types';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useAssetUpdatesStore } from '@/state/assetUpdates/assetUpdates';
import { useClaimablesStore } from '@/state/claimables/claimables';
import { staleBalancesStore } from '@/state/staleBalances';
import { useWalletsStore } from '@/state/wallets/walletsStore';

import { watchAssetUpdates } from './useWatchAssetUpdates';

const TEST_ADDRESS = '0x123';

const mockGetAssetUpdates = vi.fn<() => Promise<{ data: { result: Record<string, UserAsset> } }>>(async () => ({
  data: {
    result: {},
  },
}));

const mockClaimablesFetch = vi.fn<(params?: unknown, options?: unknown) => Promise<null>>(async () => null);
const mockRewardsFetch = vi.fn<(params?: unknown, options?: unknown) => Promise<null>>(async () => null);
const mockPositionsFetch = vi.fn<(params?: unknown, options?: unknown) => Promise<null>>(async () => null);
const mockUserAssetsFetch = vi.fn<(params?: unknown, options?: unknown) => Promise<null>>(async () => null);

vi.mock('@/resources/platform/client', () => ({
  getPlatformClient: () => ({
    get: mockGetAssetUpdates,
  }),
}));

vi.mock('@/features/config/hooks/experimentalHooks', () => ({}));
vi.mock('@/features/config/stores/experimentalConfigStore', () => ({
  getExperimentalFlag: vi.fn(() => false),
}));

vi.mock('@/resources/nfts', () => ({
  invalidateAddressNftsQueries: vi.fn(),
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

vi.mock('@/state/wallets/walletsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  const useWalletsStore = createBaseStore(() => ({ accountAddress: '0x123' }));
  return { getAccountAddress: () => useWalletsStore.getState().accountAddress, useWalletsStore };
});

vi.mock('@/state/swaps/swapsStore', () => ({
  useSwapsStore: {
    getState: () => ({
      preferredNetwork: undefined,
    }),
  },
}));

vi.mock('@/utils/ethereumUtils', () => ({
  getUniqueId: (address: string, chainId: number) => `${address}_${chainId}`,
}));

vi.mock('@/analytics', () => ({
  analytics: {
    track: vi.fn(),
  },
}));

const BASE_TOKEN_ADDRESS = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as Address;
const OPTIMISM_TOKEN_ADDRESS = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' as Address;
const MAINNET_TOKEN_ADDRESS = '0xcccccccccccccccccccccccccccccccccccccccc' as Address;

describe('watchAssetUpdates', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    resetStores();

    useUserAssetsStore.getState(TEST_ADDRESS);
    useUserAssetsStore.setState(
      state => ({
        ...state,
        fetch: async (params, options) => mockUserAssetsFetch(params, options),
      }),
      false,
      TEST_ADDRESS
    );
    usePositionsStore.setState(state => ({
      ...state,
      fetch: async (params, options) => mockPositionsFetch(params, options),
    }));
    useClaimablesStore.setState(state => ({
      ...state,
      fetch: async (params, options) => mockClaimablesFetch(params, options),
    }));
    useRewardsBalanceStore.setState(state => ({
      ...state,
      fetch: async (params, options) => mockRewardsFetch(params, options),
    }));
    vi.mocked(invalidateAddressNftsQueries).mockImplementation(async () => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('deduplicates watched hashes and preserves the watched array reference when nothing new is added', () => {
    seedUserAssets([
      buildParsedSearchAsset({
        address: BASE_TOKEN_ADDRESS,
        balanceAmount: '0',
        chainId: 8453,
        name: 'Token A',
        network: 'Base',
        symbol: 'TKNA',
      }),
    ]);

    const transaction = buildAssetUpdateTransaction();
    useAssetUpdatesStore.getState().addWatchedTransactions({
      address: TEST_ADDRESS,
      transactions: [transaction, transaction],
    });

    const watchedTransactions = useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS];
    expect(watchedTransactions).toHaveLength(1);

    useAssetUpdatesStore.getState().addWatchedTransactions({
      address: TEST_ADDRESS,
      transactions: [transaction],
    });

    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toBe(watchedTransactions);
  });

  it('updates every touched chain and clears the watch once all expected balances change', async () => {
    seedUserAssets([
      buildParsedSearchAsset({
        address: BASE_TOKEN_ADDRESS,
        balanceAmount: '0',
        chainId: 8453,
        name: 'Token A',
        network: 'Base',
        symbol: 'TKNA',
      }),
      buildParsedSearchAsset({
        address: OPTIMISM_TOKEN_ADDRESS,
        balanceAmount: '0',
        chainId: 10,
        name: 'Token B',
        network: 'Optimism',
        symbol: 'TKNB',
      }),
      buildParsedSearchAsset({
        address: MAINNET_TOKEN_ADDRESS,
        balanceAmount: '7',
        chainId: 1,
        name: 'Token C',
        network: 'Ethereum',
        symbol: 'TKNC',
      }),
    ]);

    const transaction = buildAssetUpdateTransaction();
    useAssetUpdatesStore.getState().addWatchedTransactions({
      address: TEST_ADDRESS,
      transactions: [transaction],
    });
    mockGetAssetUpdates.mockResolvedValue({
      data: {
        result: {
          [`${BASE_TOKEN_ADDRESS}:8453`]: buildUserAsset({
            address: BASE_TOKEN_ADDRESS,
            chainId: 8453,
            name: 'Token A',
            network: 'Base',
            quantity: '1000000000000000000',
            symbol: 'TKNA',
            value: '1',
          }),
          [`${OPTIMISM_TOKEN_ADDRESS}:10`]: buildUserAsset({
            address: OPTIMISM_TOKEN_ADDRESS,
            chainId: 10,
            name: 'Token B',
            network: 'Optimism',
            quantity: '1000000000000000000',
            symbol: 'TKNB',
            value: '1',
          }),
        },
      },
    });
    mockGetAssetUpdates.mockClear();

    await watchAssetUpdates({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: 'ETH',
      watchedTransactions: useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS] ?? [],
    });

    expect(mockGetAssetUpdates).toHaveBeenCalledWith(
      '/assets/GetAssetUpdates',
      expect.objectContaining({
        params: {
          address: TEST_ADDRESS,
          chainIds: '8453,10',
          currency: 'ETH',
          forcedTokens: `${BASE_TOKEN_ADDRESS}:8453,${OPTIMISM_TOKEN_ADDRESS}:10`,
        },
        timeout: 20000,
      })
    );
    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toBeUndefined();
    expect(mockPositionsFetch).toHaveBeenCalledWith(undefined, { force: true });
    expect(mockClaimablesFetch).toHaveBeenCalledWith(undefined, { force: true });
    expect(mockRewardsFetch).toHaveBeenCalledWith(undefined, { force: true });
    expect(invalidateAddressNftsQueries).toHaveBeenCalledWith(TEST_ADDRESS);

    const userAssets = useUserAssetsStore.getState(TEST_ADDRESS).userAssets;
    expect(userAssets.get(getUniqueId(BASE_TOKEN_ADDRESS, 8453))?.balance.amount).toBe('1');
    expect(userAssets.get(getUniqueId(OPTIMISM_TOKEN_ADDRESS, 10))?.balance.amount).toBe('1');
    expect(userAssets.get(getUniqueId(MAINNET_TOKEN_ADDRESS, 1))?.balance.amount).toBe('7');
  });

  it('keeps watching until every expected balance has changed, then clears on a later poll', async () => {
    seedUserAssets([
      buildParsedSearchAsset({
        address: BASE_TOKEN_ADDRESS,
        balanceAmount: '0',
        chainId: 8453,
        name: 'Token A',
        network: 'Base',
        symbol: 'TKNA',
      }),
      buildParsedSearchAsset({
        address: OPTIMISM_TOKEN_ADDRESS,
        balanceAmount: '2',
        chainId: 10,
        name: 'Token B',
        network: 'Optimism',
        symbol: 'TKNB',
      }),
    ]);

    const transaction = buildAssetUpdateTransaction();
    useAssetUpdatesStore.getState().addWatchedTransactions({
      address: TEST_ADDRESS,
      transactions: [transaction],
    });
    mockGetAssetUpdates
      .mockResolvedValueOnce({
        data: {
          result: {
            [`${BASE_TOKEN_ADDRESS}:8453`]: buildUserAsset({
              address: BASE_TOKEN_ADDRESS,
              chainId: 8453,
              name: 'Token A',
              network: 'Base',
              quantity: '1000000000000000000',
              symbol: 'TKNA',
              value: '1',
            }),
            [`${OPTIMISM_TOKEN_ADDRESS}:10`]: buildUserAsset({
              address: OPTIMISM_TOKEN_ADDRESS,
              chainId: 10,
              name: 'Token B',
              network: 'Optimism',
              quantity: '2000000000000000000',
              symbol: 'TKNB',
              value: '2',
            }),
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          result: {
            [`${BASE_TOKEN_ADDRESS}:8453`]: buildUserAsset({
              address: BASE_TOKEN_ADDRESS,
              chainId: 8453,
              name: 'Token A',
              network: 'Base',
              quantity: '1000000000000000000',
              symbol: 'TKNA',
              value: '1',
            }),
            [`${OPTIMISM_TOKEN_ADDRESS}:10`]: buildUserAsset({
              address: OPTIMISM_TOKEN_ADDRESS,
              chainId: 10,
              name: 'Token B',
              network: 'Optimism',
              quantity: '1000000000000000000',
              symbol: 'TKNB',
              value: '1',
            }),
          },
        },
      });

    await watchAssetUpdates({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: 'ETH',
      watchedTransactions: useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS] ?? [],
    });

    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toHaveLength(1);
    expect(mockPositionsFetch).not.toHaveBeenCalled();
    expect(mockClaimablesFetch).not.toHaveBeenCalled();
    expect(mockRewardsFetch).not.toHaveBeenCalled();
    expect(invalidateAddressNftsQueries).not.toHaveBeenCalled();

    const userAssets = useUserAssetsStore.getState(TEST_ADDRESS).userAssets;
    expect(userAssets.get(getUniqueId(BASE_TOKEN_ADDRESS, 8453))?.balance.amount).toBe('1');
    expect(userAssets.get(getUniqueId(OPTIMISM_TOKEN_ADDRESS, 10))?.balance.amount).toBe('2');

    await watchAssetUpdates({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: 'ETH',
      watchedTransactions: useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS] ?? [],
    });

    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toBeUndefined();
    expect(mockPositionsFetch).toHaveBeenCalledWith(undefined, { force: true });
    expect(mockClaimablesFetch).toHaveBeenCalledWith(undefined, { force: true });
    expect(mockRewardsFetch).toHaveBeenCalledWith(undefined, { force: true });
    expect(invalidateAddressNftsQueries).toHaveBeenCalledWith(TEST_ADDRESS);

    const finalUserAssets = useUserAssetsStore.getState(TEST_ADDRESS).userAssets;
    expect(finalUserAssets.get(getUniqueId(BASE_TOKEN_ADDRESS, 8453))?.balance.amount).toBe('1');
    expect(finalUserAssets.get(getUniqueId(OPTIMISM_TOKEN_ADDRESS, 10))?.balance.amount).toBe('1');
  });

  it('preserves newer watched transactions added while an asset update poll is in flight', async () => {
    seedUserAssets([
      buildParsedSearchAsset({
        address: BASE_TOKEN_ADDRESS,
        balanceAmount: '0',
        chainId: 8453,
        name: 'Token A',
        network: 'Base',
        symbol: 'TKNA',
      }),
      buildParsedSearchAsset({
        address: OPTIMISM_TOKEN_ADDRESS,
        balanceAmount: '0',
        chainId: 10,
        name: 'Token B',
        network: 'Optimism',
        symbol: 'TKNB',
      }),
    ]);

    const firstTransaction = buildAssetUpdateTransaction({
      hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
    });
    const secondTransaction = buildAssetUpdateTransaction({
      hash: '0x2222222222222222222222222222222222222222222222222222222222222222',
    });
    const response = createDeferred<{ data: { result: Record<string, UserAsset> } }>();

    useAssetUpdatesStore.getState().addWatchedTransactions({
      address: TEST_ADDRESS,
      transactions: [firstTransaction],
    });
    mockGetAssetUpdates.mockImplementation(async () => response.promise);

    const watchPromise = watchAssetUpdates({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: 'ETH',
      watchedTransactions: useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS] ?? [],
    });

    useAssetUpdatesStore.getState().addWatchedTransactions({
      address: TEST_ADDRESS,
      transactions: [secondTransaction],
    });

    response.resolve({
      data: {
        result: {
          [`${BASE_TOKEN_ADDRESS}:8453`]: buildUserAsset({
            address: BASE_TOKEN_ADDRESS,
            chainId: 8453,
            name: 'Token A',
            network: 'Base',
            quantity: '1000000000000000000',
            symbol: 'TKNA',
            value: '1',
          }),
          [`${OPTIMISM_TOKEN_ADDRESS}:10`]: buildUserAsset({
            address: OPTIMISM_TOKEN_ADDRESS,
            chainId: 10,
            name: 'Token B',
            network: 'Optimism',
            quantity: '1000000000000000000',
            symbol: 'TKNB',
            value: '1',
          }),
        },
      },
    });
    await watchPromise;

    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toEqual([
      expect.objectContaining({
        transaction: expect.objectContaining({
          hash: secondTransaction.hash,
        }),
      }),
    ]);
  });

  it('captures the baseline from the transaction snapshot before a partial refresh reaches user assets', async () => {
    seedUserAssets([
      buildParsedSearchAsset({
        address: BASE_TOKEN_ADDRESS,
        balanceAmount: '1',
        chainId: 8453,
        name: 'Token A',
        network: 'Base',
        symbol: 'TKNA',
      }),
      buildParsedSearchAsset({
        address: OPTIMISM_TOKEN_ADDRESS,
        balanceAmount: '0',
        chainId: 10,
        name: 'Token B',
        network: 'Optimism',
        symbol: 'TKNB',
      }),
    ]);

    useAssetUpdatesStore.getState().addWatchedTransactions({
      address: TEST_ADDRESS,
      transactions: [
        buildAssetUpdateTransaction({
          buyBalanceAmount: '0',
          sellBalanceAmount: '0',
        }),
      ],
    });

    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toEqual([
      expect.objectContaining({
        baselineQuantitiesByAssetId: {
          [getUniqueId(BASE_TOKEN_ADDRESS, 8453)]: '0',
          [getUniqueId(OPTIMISM_TOKEN_ADDRESS, 10)]: '0',
        },
      }),
    ]);

    mockGetAssetUpdates.mockResolvedValue({
      data: {
        result: {
          [`${BASE_TOKEN_ADDRESS}:8453`]: buildUserAsset({
            address: BASE_TOKEN_ADDRESS,
            chainId: 8453,
            name: 'Token A',
            network: 'Base',
            quantity: '1000000000000000000',
            symbol: 'TKNA',
            value: '1',
          }),
          [`${OPTIMISM_TOKEN_ADDRESS}:10`]: buildUserAsset({
            address: OPTIMISM_TOKEN_ADDRESS,
            chainId: 10,
            name: 'Token B',
            network: 'Optimism',
            quantity: '1000000000000000000',
            symbol: 'TKNB',
            value: '1',
          }),
        },
      },
    });

    await watchAssetUpdates({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: 'ETH',
      watchedTransactions: useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS] ?? [],
    });

    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toBeUndefined();
  });

  it('removes only timed-out watches and forces a full user-assets fetch', async () => {
    seedUserAssets([
      buildParsedSearchAsset({
        address: BASE_TOKEN_ADDRESS,
        balanceAmount: '0',
        chainId: 8453,
        name: 'Token A',
        network: 'Base',
        symbol: 'TKNA',
      }),
      buildParsedSearchAsset({
        address: OPTIMISM_TOKEN_ADDRESS,
        balanceAmount: '0',
        chainId: 10,
        name: 'Token B',
        network: 'Optimism',
        symbol: 'TKNB',
      }),
    ]);

    const timedOutTransaction = buildAssetUpdateTransaction({
      hash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    });
    const activeTransaction = buildAssetUpdateTransaction({
      hash: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    });

    useAssetUpdatesStore.getState().addWatchedTransactions({
      address: TEST_ADDRESS,
      transactions: [timedOutTransaction, activeTransaction],
    });
    useAssetUpdatesStore.setState(state => ({
      watchedTransactions: {
        ...state.watchedTransactions,
        [TEST_ADDRESS]:
          state.watchedTransactions[TEST_ADDRESS]?.map((watch, index) =>
            index === 0 ? { ...watch, pollingStartedAt: watch.pollingStartedAt - 31_000 } : watch
          ) ?? [],
      },
    }));
    mockGetAssetUpdates.mockResolvedValue({
      data: {
        result: {
          [`${BASE_TOKEN_ADDRESS}:8453`]: buildUserAsset({
            address: BASE_TOKEN_ADDRESS,
            chainId: 8453,
            name: 'Token A',
            network: 'Base',
            quantity: '0',
            symbol: 'TKNA',
            value: '0',
          }),
          [`${OPTIMISM_TOKEN_ADDRESS}:10`]: buildUserAsset({
            address: OPTIMISM_TOKEN_ADDRESS,
            chainId: 10,
            name: 'Token B',
            network: 'Optimism',
            quantity: '0',
            symbol: 'TKNB',
            value: '0',
          }),
        },
      },
    });

    await watchAssetUpdates({
      abortController: new AbortController(),
      address: TEST_ADDRESS,
      currency: 'ETH',
      watchedTransactions: useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS] ?? [],
    });

    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]).toEqual([
      expect.objectContaining({
        transaction: expect.objectContaining({
          hash: activeTransaction.hash,
        }),
      }),
    ]);
    expect(mockUserAssetsFetch).toHaveBeenCalledWith(undefined, { force: true });
    expect(mockPositionsFetch).toHaveBeenCalledWith(undefined, { force: true });
    expect(mockClaimablesFetch).toHaveBeenCalledWith(undefined, { force: true });
    expect(mockRewardsFetch).toHaveBeenCalledWith(undefined, { force: true });
    expect(invalidateAddressNftsQueries).toHaveBeenCalledWith(TEST_ADDRESS);
  });

  it('expires timed-out watches once while failed polls leave live watches and balances untouched', async () => {
    const loggerError = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const loggerWarn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    seedUserAssets([
      buildParsedSearchAsset({
        address: BASE_TOKEN_ADDRESS,
        balanceAmount: '5',
        chainId: 8453,
        name: 'Token A',
        network: 'Base',
        symbol: 'TKNA',
      }),
      buildParsedSearchAsset({
        address: OPTIMISM_TOKEN_ADDRESS,
        balanceAmount: '3',
        chainId: 10,
        name: 'Token B',
        network: 'Optimism',
        symbol: 'TKNB',
      }),
    ]);
    const initialUserAssets = useUserAssetsStore.getState(TEST_ADDRESS).userAssets;

    const timedOutTransaction = { ...buildAssetUpdateTransaction({ hash: '0xa' }), minedAt: Math.floor(Date.now() / 1000) };
    const liveTransaction = { ...buildAssetUpdateTransaction({ hash: '0xb' }), minedAt: timedOutTransaction.minedAt + 31 };
    const addedInFlightTransaction = buildAssetUpdateTransaction({ hash: '0xc' });
    const { addWatchedTransactions } = useAssetUpdatesStore.getState();

    addWatchedTransactions({ address: TEST_ADDRESS, transactions: [timedOutTransaction] });
    vi.setSystemTime(Date.now() + 31_000);
    addWatchedTransactions({ address: TEST_ADDRESS, transactions: [liveTransaction] });

    const liveStaleBalance = { address: OPTIMISM_TOKEN_ADDRESS, expirationTime: Date.now() + 60_000, transactionHash: '0xb' };
    staleBalancesStore.setState({
      staleBalances: {
        [TEST_ADDRESS]: {
          8453: { [BASE_TOKEN_ADDRESS]: { address: BASE_TOKEN_ADDRESS, expirationTime: Date.now() - 1, transactionHash: '0xa' } },
          10: { [OPTIMISM_TOKEN_ADDRESS]: liveStaleBalance },
        },
      },
    });

    const firstError = new Error('first request failed');
    const secondError = new Error('second request failed');
    mockGetAssetUpdates
      .mockImplementationOnce(async () => {
        addWatchedTransactions({ address: TEST_ADDRESS, transactions: [addedInFlightTransaction] });
        throw firstError;
      })
      .mockRejectedValueOnce(secondError);

    const poll = () =>
      watchAssetUpdates({
        abortController: new AbortController(),
        address: TEST_ADDRESS,
        currency: 'ETH',
        watchedTransactions: useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS] ?? [],
      });
    await poll();
    await poll();

    expect(useAssetUpdatesStore.getState().watchedTransactions[TEST_ADDRESS]?.map(watch => watch.transaction.hash)).toEqual([
      liveTransaction.hash,
      addedInFlightTransaction.hash,
    ]);
    expect(staleBalancesStore.getState().staleBalances[TEST_ADDRESS]).toEqual({
      8453: {},
      10: { [OPTIMISM_TOKEN_ADDRESS]: liveStaleBalance },
    });
    expect(useUserAssetsStore.getState(TEST_ADDRESS).userAssets).toBe(initialUserAssets);

    expect(loggerWarn).toHaveBeenCalledTimes(1);
    expect(vi.mocked(analytics.track).mock.calls).toEqual([[event.minedTransactionAssetsTimedOut, { chainId: 8453, type: 'swap' }]]);
    for (const refresh of [mockUserAssetsFetch, mockPositionsFetch, mockClaimablesFetch, mockRewardsFetch]) {
      expect(refresh.mock.calls).toEqual([[undefined, { force: true }]]);
    }
    expect(vi.mocked(invalidateAddressNftsQueries).mock.calls).toEqual([[TEST_ADDRESS]]);

    const errorMessage = '[watchAssetUpdates]: Polling GetAssetUpdates failed';
    expect(loggerError.mock.calls).toEqual([[new RainbowError(errorMessage, firstError)], [new RainbowError(errorMessage, secondError)]]);
  });
});

function resetStores() {
  useAssetUpdatesStore.setState({ watchedTransactions: {} });
  staleBalancesStore.setState({ staleBalances: {} });
  useWalletsStore.setState({ accountAddress: TEST_ADDRESS });
  userAssetsStoreManager.setState({
    currency: 'ETH',
    hiddenAssetBalances: {},
  });
}

function seedUserAssets(assets: ParsedSearchAsset[]) {
  useUserAssetsStore.getState(TEST_ADDRESS);
  useUserAssetsStore.setState(
    state => ({
      ...state,
      address: TEST_ADDRESS,
      userAssets: new Map(assets.map(asset => [asset.uniqueId, asset])),
    }),
    false,
    TEST_ADDRESS
  );
}

function buildAssetUpdateTransaction({
  buyBalanceAmount,
  hash,
  sellBalanceAmount,
}: {
  buyBalanceAmount?: string;
  hash?: string;
  sellBalanceAmount?: string;
} = {}) {
  return {
    asset: null,
    chainId: 8453,
    changes: [
      {
        asset: {
          address: BASE_TOKEN_ADDRESS,
          balance:
            typeof sellBalanceAmount === 'string'
              ? {
                  amount: sellBalanceAmount,
                  display: sellBalanceAmount,
                }
              : undefined,
          chainId: 8453,
          decimals: 18,
          name: 'Token A',
          network: 'Base',
          symbol: 'TKNA',
          uniqueId: getUniqueId(BASE_TOKEN_ADDRESS, 8453),
        },
        direction: TransactionDirection.OUT,
      },
      {
        asset: {
          address: OPTIMISM_TOKEN_ADDRESS,
          balance:
            typeof buyBalanceAmount === 'string'
              ? {
                  amount: buyBalanceAmount,
                  display: buyBalanceAmount,
                }
              : undefined,
          chainId: 10,
          decimals: 18,
          name: 'Token B',
          network: 'Optimism',
          symbol: 'TKNB',
          uniqueId: getUniqueId(OPTIMISM_TOKEN_ADDRESS, 10),
        },
        direction: TransactionDirection.IN,
      },
    ],
    hash: hash ?? '0x1111111111111111111111111111111111111111111111111111111111111111',
    minedAt: undefined,
    type: 'swap' as const,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });

  return { promise, resolve };
}

function buildParsedSearchAsset({
  address,
  balanceAmount,
  chainId,
  name,
  network,
  symbol,
}: {
  address: Address;
  balanceAmount: string;
  chainId: number;
  name: string;
  network: string;
  symbol: string;
}): ParsedSearchAsset {
  return {
    address,
    balance: {
      amount: balanceAmount,
      display: balanceAmount,
    },
    chainId,
    chainName: network,
    colors: {
      fallback: '#ffffff',
      primary: '#000000',
      shadow: '#111111',
    },
    decimals: 18,
    highLiquidity: true,
    isNativeAsset: false,
    isRainbowCurated: false,
    isVerified: true,
    mainnetAddress: address,
    name,
    native: {
      balance: {
        amount: balanceAmount,
        display: balanceAmount,
      },
      price: {
        amount: 1,
        change: '0',
        display: '$1',
      },
    },
    networks: {
      [chainId]: {
        address,
        decimals: 18,
      },
    },
    price: {
      changed_at: 0,
      relative_change_24h: 0,
      value: 1,
    },
    symbol,
    uniqueId: getUniqueId(address, chainId),
    updatedAt: '0',
  };
}

function buildUserAsset({
  address,
  chainId,
  name,
  network,
  quantity,
  symbol,
  value,
}: {
  address: Address;
  chainId: number;
  name: string;
  network: string;
  quantity: string;
  symbol: string;
  value: string;
}): UserAsset {
  return {
    asset: {
      address,
      bridging: {
        bridgeable: true,
        networks: {},
      },
      chainId,
      colors: {
        fallback: '#ffffff',
        primary: '#000000',
      },
      decimals: 18,
      name,
      network,
      networks: {
        [chainId]: {
          address,
          decimals: 18,
        },
      },
      price: {
        changedAt: '1970-01-01T00:00:00Z',
        relativeChange24h: 0,
        value: 1,
      },
      symbol,
      transferable: true,
      type: 'erc20',
      verified: true,
    },
    quantity,
    updatedAt: '0',
    value,
  };
}
