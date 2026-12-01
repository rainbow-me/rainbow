import { type createBaseStore } from '@storesjs/stores';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useSolanaBalancesAddress, useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';

import { useLiveWalletBalance } from './useLiveWalletBalance';

vi.mock('@/state/assets/userAssets', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return {
    useUserAssetsStore: createBaseStore(() => ({
      address: 'account-a',
      getTotalBalance: () => 100,
      userAssets: new Map(),
      status: 'success',
    })),
  };
});
vi.mock('@/state/assets/userAssetsStoreManager', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { userAssetsStoreManager: createBaseStore(() => ({ currency: 'USD' })) };
});
vi.mock('@/features/solana/data/solanaBalancesStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return {
    useSolanaBalancesAddress: createBaseStore<string | null>(() => 'solana-a'),
    useSolanaWalletBalances: createBaseStore(() => ({ data: { total: '50' }, isLoading: false })),
  };
});
vi.mock('@/state/liveTokens/liveTokensStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useLiveTokensStore: createBaseStore(() => ({ tokens: null })) };
});
vi.mock('@/features/perps/stores/derived/useHyperliquidBalance', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useHyperliquidBalance: createBaseStore(() => '0') };
});
vi.mock('@/features/polymarket/stores/derived/usePolymarketAccountValueSummary', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { usePolymarketAccountValueSummary: createBaseStore(() => ({ totalValueNative: '0' })) };
});
vi.mock('@/features/positions/stores/positionsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { usePositionsStore: createBaseStore(() => ({ getBalance: () => '0' })) };
});
vi.mock('@/state/claimables/claimables', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useClaimablesStore: createBaseStore(() => ({ getBalance: () => '0' })) };
});
vi.mock('@/features/currency/utils/nativeDisplay', () => ({
  convertAmountToNativeDisplay: (amount: string, currency: string) => `${currency} ${amount}`,
}));

const solanaAddress = useSolanaBalancesAddress as unknown as ReturnType<typeof createBaseStore<string | null>>;
const solanaBalances = useSolanaWalletBalances as unknown as ReturnType<
  typeof createBaseStore<{ data: { total: string } | undefined; isLoading: boolean }>
>;
let unsubscribe: () => void;
let account = 0;
const displayedBalance = () => {
  useLiveWalletBalance.flushUpdates();
  return useLiveWalletBalance.getState();
};

beforeEach(() => {
  // A fresh account prevents a previous test's displayed total from being reused.
  account += 1;
  useUserAssetsStore.setState({ address: `account-${account}`, getTotalBalance: () => 100, userAssets: new Map(), status: 'success' });
  userAssetsStoreManager.setState({ currency: 'USD' });
  solanaAddress.setState('solana-a', true);
  solanaBalances.setState({ data: { total: '50' }, isLoading: false });
  unsubscribe = useLiveWalletBalance.subscribe(() => undefined);
  displayedBalance();
});
afterEach(() => unsubscribe());

it.each(['evm', 'solana'])('keeps the previous amount and currency when %s finishes first', first => {
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ status: 'loading' });
  solanaBalances.setState({ data: undefined, isLoading: true });
  expect(displayedBalance()).toBe('USD 150');

  if (first === 'evm') useUserAssetsStore.setState({ getTotalBalance: () => 90, status: 'success' });
  else solanaBalances.setState({ data: { total: '45' }, isLoading: false });
  expect(displayedBalance()).toBe('USD 150');

  useUserAssetsStore.setState({ getTotalBalance: () => 90, status: 'success' });
  solanaBalances.setState({ data: { total: '45' }, isLoading: false });
  expect(displayedBalance()).toBe('EUR 135');
});

it('keeps the previous display after a failed currency refresh, then accepts a successful empty balance', () => {
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ getTotalBalance: () => 90 });
  solanaBalances.setState({ data: undefined, isLoading: false });
  expect(displayedBalance()).toBe('USD 150');
  solanaBalances.setState({ data: { total: '0' } });
  expect(displayedBalance()).toBe('EUR 90');
});

it.each(['evm', 'solana'])('never carries a total into a different %s account', changed => {
  if (changed === 'evm') useUserAssetsStore.setState({ address: 'different-account' });
  else solanaAddress.setState('solana-b', true);
  solanaBalances.setState({ data: undefined, isLoading: true });
  expect(displayedBalance()).toBe('USD 100');
  solanaBalances.setState({ data: { total: '10' }, isLoading: false });
  expect(displayedBalance()).toBe('USD 110');
});

it('uses a cached currency snapshot and continues updating same-currency balances', () => {
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ getTotalBalance: () => 90 });
  solanaBalances.setState({ data: { total: '45' } });
  expect(displayedBalance()).toBe('EUR 135');
  solanaBalances.setState({ data: { total: '46' } });
  expect(displayedBalance()).toBe('EUR 136');
});

it('preserves EVM-only behavior when Solana is disabled', () => {
  solanaAddress.setState(null, true);
  solanaBalances.setState({ data: undefined, isLoading: false });
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ getTotalBalance: () => 90, status: 'loading' });
  expect(displayedBalance()).toBe('EUR 90');
  useUserAssetsStore.setState({ getTotalBalance: () => 0 });
  expect(displayedBalance()).toBeNull();
});
