import React, { act } from 'react';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AssetUpdateTransactionWatcher } from '@/components/asset-update-transaction-watcher/AssetUpdateTransactionWatcher';
import { getUniqueId } from '@/entities/assetId';
import { TransactionDirection } from '@/entities/transactions';
import { ChainId } from '@/features/network/types/backendNetworks';
import { logger, RainbowError } from '@/logger';
import { type UserAsset } from '@/state/assets/types';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useAssetUpdatesStore, type AssetUpdateTransaction } from '@/state/assetUpdates/assetUpdates';
import { staleBalancesStore } from '@/state/staleBalances';

type AssetsResponse = { data: { result: Record<string, UserAsset> } };

const { getAssets, fetchPositions, otherRefresh } = vi.hoisted(() => ({
  getAssets: vi.fn<(path: string, options: { params: { currency: string; forcedTokens?: string } }) => Promise<AssetsResponse>>(),
  fetchPositions: vi.fn<() => Promise<null>>(),
  otherRefresh: { getState: () => ({ fetch: async () => null }) },
}));

vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({ get: getAssets }) }));
vi.mock('@/state/wallets/walletsStore', () => {
  const useWalletsStore = createBaseStore(() => ({ accountAddress: '0x0000000000000000000000000000000000000001' }));
  return { useAccountAddress: () => useWalletsStore(state => state.accountAddress), useWalletsStore };
});
vi.mock('@/features/positions/stores/positionsStore', () => ({ usePositionsStore: { getState: () => ({ fetch: fetchPositions }) } }));
vi.mock('@/state/claimables/claimables', () => ({ useClaimablesStore: otherRefresh }));
vi.mock('@/features/rnbw-rewards/stores/rewardsBalanceStore', () => ({ useRewardsBalanceStore: otherRefresh }));
vi.mock('@/resources/nfts', () => ({ invalidateAddressNftsQueries: vi.fn() }));
vi.mock('@/resources/addys/client', () => ({ isStaging: () => false }));
vi.mock('@/analytics', () => ({ analytics: { track: vi.fn() } }));
vi.mock('@/features/config/stores/experimentalConfigStore', () => ({ getExperimentalFlag: () => false }));
vi.mock('@/features/config/hooks/experimentalHooks', () => ({}));

const ACCOUNT = '0x0000000000000000000000000000000000000001';
const TOKEN = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const HINTED_TOKEN = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const ROOT = 123;

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(logger, 'error').mockImplementation(() => undefined);
  vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
  getAssets.mockReset();
  fetchPositions.mockReset().mockReturnValue(Promise.withResolvers<null>().promise);
  useAssetUpdatesStore.setState({ watchedTransactions: {} });
  staleBalancesStore.setState({ staleBalances: {} });
  userAssetsStoreManager.setState({ currency: 'USD' });
  useUserAssetsStore.getState(ACCOUNT).updateAssets(Object.values(balanceResponse('5').data.result));
});

afterEach(() => {
  act(() => renderer.unmountComponentAtNode(ROOT));
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('withholds the next poll until the full refresh settles, without waiting for related refreshes', async () => {
  const refresh = Promise.withResolvers<AssetsResponse>();
  const polledTokens: string[] = [];
  getAssets.mockImplementation(async (_, { params }) => {
    if (!params.forcedTokens) return refresh.promise;
    polledTokens.push(params.forcedTokens);
    if (polledTokens.length === 1) throw new Error('request failed');
    return balanceResponse('7');
  });

  await mountWithExpiredAndLiveWatches();
  await advance(2_000);
  expect(fullRefreshCount()).toBe(1);
  expect(polledTokens).toEqual([`${TOKEN}:1`]);

  staleBalancesStore.getState().addStaleBalance({
    address: ACCOUNT,
    chainId: ChainId.mainnet,
    info: { address: HINTED_TOKEN, transactionHash: '0xb' },
  });
  refresh.resolve(balanceResponse('5'));
  await advance(1_000);

  expect(polledTokens).toEqual([`${TOKEN}:1`, `${TOKEN}:1,${HINTED_TOKEN}:1`]);
  expect(balance()).toBe('7');
  expect(watchedHashes()).toEqual([]);
});

it('discards polls superseded by a currency change, whether they fail first or succeed last', async () => {
  const polls = {
    USD: Promise.withResolvers<AssetsResponse>(),
    EUR: Promise.withResolvers<AssetsResponse>(),
    GBP: Promise.withResolvers<AssetsResponse>(),
  };
  getAssets.mockImplementation(async (_, { params }) =>
    params.forcedTokens ? polls[params.currency as keyof typeof polls].promise : balanceResponse('7')
  );

  await mountWithExpiredAndLiveWatches();
  await act(async () => userAssetsStoreManager.setState({ currency: 'EUR' }));
  await act(async () => userAssetsStoreManager.setState({ currency: 'GBP' }));

  polls.USD.reject(new Error('superseded request failed'));
  await advance(0);
  expect(watchedHashes()).toEqual(['0xa', '0xb']);
  expect(fullRefreshCount()).toBe(0);
  expect(logger.error).not.toHaveBeenCalled();

  polls.GBP.resolve(balanceResponse('7'));
  await advance(0);
  expect(watchedHashes()).toEqual([]);
  expect(fullRefreshCount()).toBe(1);

  polls.EUR.resolve(balanceResponse('6'));
  await advance(0);
  expect(balance()).toBe('7');
  expect(fullRefreshCount()).toBe(1);
});

it('keeps cached balances and the live watch when the poll and its refreshes fail', async () => {
  const relatedError = new Error('positions failed');
  getAssets.mockRejectedValue(new Error('request failed'));
  fetchPositions.mockRejectedValue(relatedError);

  await mountWithExpiredAndLiveWatches();

  expect(fullRefreshCount()).toBe(1);
  expect(balance()).toBe('5');
  expect(watchedHashes()).toEqual(['0xb']);
  expect(logger.error).toHaveBeenCalledWith(new RainbowError('[watchAssetUpdates]: Polling GetAssetUpdates failed', relatedError));
});

async function mountWithExpiredAndLiveWatches() {
  const { addWatchedTransactions } = useAssetUpdatesStore.getState();
  addWatchedTransactions({ address: ACCOUNT, transactions: [transaction('0xa')] });
  vi.setSystemTime(Date.now() + 31_000);
  addWatchedTransactions({ address: ACCOUNT, transactions: [transaction('0xb')] });
  await act(async () => renderer.render(<AssetUpdateTransactionWatcher />, ROOT, undefined, undefined));
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function fullRefreshCount() {
  return getAssets.mock.calls.filter(([, { params }]) => !params.forcedTokens).length;
}

function balance() {
  return useUserAssetsStore.getState(ACCOUNT).getUserAsset(getUniqueId(TOKEN, ChainId.mainnet))?.balance.amount;
}

function watchedHashes() {
  return (useAssetUpdatesStore.getState().watchedTransactions[ACCOUNT] ?? []).map(watch => watch.transaction.hash);
}

function transaction(hash: string): AssetUpdateTransaction {
  return {
    asset: null,
    chainId: ChainId.mainnet,
    changes: [
      {
        asset: {
          address: TOKEN,
          balance: { amount: '5', display: '5' },
          chainId: ChainId.mainnet,
          decimals: 18,
          name: 'Token',
          network: 'Ethereum',
          symbol: 'TKN',
          uniqueId: getUniqueId(TOKEN, ChainId.mainnet),
        },
        direction: TransactionDirection.OUT,
      },
    ],
    hash,
    type: 'send',
  };
}

function balanceResponse(amount: string): AssetsResponse {
  return {
    data: {
      result: {
        [`${TOKEN}:1`]: {
          asset: { address: TOKEN, chainId: ChainId.mainnet, decimals: 18, name: 'Token', symbol: 'TKN', colors: {}, price: { value: 1 } },
          quantity: `${amount}${'0'.repeat(18)}`,
          value: amount,
        },
      },
    },
  };
}
