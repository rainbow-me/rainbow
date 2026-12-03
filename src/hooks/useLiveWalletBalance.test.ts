import { type createBaseStore } from '@storesjs/stores';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type ParsedSearchAsset } from '@/__swaps__/types/assets';
import { useSolanaBalancesAddress, useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';

import { useLiveWalletBalance } from './useLiveWalletBalance';

vi.mock('@/state/assets/userAssets', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return {
    useUserAssetsStore: createBaseStore((_set, get) => ({
      address: 'account-a',
      userAssets: new Map(),
      hiddenAssets: new Set<string>(),
      status: 'success',
      isInitialLoad: () => {
        const state = get() as { userAssets: Map<string, ParsedSearchAsset>; status: string };
        return !state.userAssets.size && state.status === 'loading';
      },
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
    useSolanaWalletBalances: createBaseStore(() => ({ data: undefined, isLoading: false })),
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
  return { usePositionsStore: createBaseStore(() => ({ getBalance: () => '0', getData: () => undefined })) };
});
vi.mock('@/state/claimables/claimables', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useClaimablesStore: createBaseStore(() => ({ getBalance: () => '0', getData: () => undefined })) };
});
vi.mock('@/features/currency/utils/nativeDisplay', () => ({
  convertAmountToNativeDisplay: (amount: string, currency: string) => `${currency} ${amount}`,
}));

const solanaAddress = useSolanaBalancesAddress as unknown as ReturnType<typeof createBaseStore<string | null>>;
const solanaBalances = useSolanaWalletBalances as unknown as ReturnType<
  typeof createBaseStore<{ data: ReturnType<typeof balanceData> | undefined; isLoading: boolean }>
>;
const evmAssets = (amount: number) => {
  const uniqueId = 'eth_1' as ParsedSearchAsset['uniqueId'];
  const asset = { uniqueId, native: { balance: { amount: String(amount) } } } as ParsedSearchAsset;
  return new Map(amount ? [[uniqueId, asset]] : []);
};
const SOL_ID = 'So11111111111111111111111111111111111111111_1399811149';
const SPL_ID = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263_1399811149';
const balanceData = (value: string) => ({
  balances: new Map<string, { uniqueId: string; value?: string }>([[SOL_ID, { uniqueId: SOL_ID, value }]]),
});

let unsubscribe: () => void;
let account = 0;
const displayedBalance = () => {
  useLiveWalletBalance.flushUpdates();
  return useLiveWalletBalance.getState();
};

beforeEach(() => {
  // A fresh account prevents a previous test's displayed total from being reused.
  account += 1;
  useUserAssetsStore.setState({
    address: `0x${account}`,
    userAssets: evmAssets(100),
    hiddenAssets: new Set(),
    status: 'success',
  });
  userAssetsStoreManager.setState({ currency: 'USD' });
  solanaAddress.setState('solana-a', true);
  solanaBalances.setState({ data: balanceData('50'), isLoading: false });
  unsubscribe = useLiveWalletBalance.subscribe(() => undefined);
  displayedBalance();
});
afterEach(() => unsubscribe());

it.each(['evm', 'solana'])('keeps the previous amount and currency when %s finishes first', first => {
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ status: 'loading' });
  solanaBalances.setState({ data: undefined, isLoading: true });
  expect(displayedBalance()).toBe('USD 150');

  if (first === 'evm') useUserAssetsStore.setState({ userAssets: evmAssets(90), status: 'success' });
  else solanaBalances.setState({ data: balanceData('45'), isLoading: false });
  expect(displayedBalance()).toBe('USD 150');

  useUserAssetsStore.setState({ userAssets: evmAssets(90), status: 'success' });
  solanaBalances.setState({ data: balanceData('45'), isLoading: false });
  expect(displayedBalance()).toBe('EUR 135');
});

it('keeps the previous display after a failed currency refresh, then accepts a successful empty balance', () => {
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ userAssets: evmAssets(90) });
  solanaBalances.setState({ data: undefined, isLoading: false });
  expect(displayedBalance()).toBe('USD 150');
  solanaBalances.setState({ data: { balances: new Map() } });
  expect(displayedBalance()).toBe('EUR 90');
});

it.each(['evm', 'solana'])('never carries a total into a different %s account', changed => {
  if (changed === 'evm') useUserAssetsStore.setState({ address: '0xdifferent' });
  else solanaAddress.setState('solana-b', true);
  solanaBalances.setState({ data: undefined, isLoading: true });
  expect(displayedBalance()).toBe('USD 100');
  solanaBalances.setState({ data: balanceData('10'), isLoading: false });
  expect(displayedBalance()).toBe('USD 110');
});

it('uses a cached currency snapshot and continues updating same-currency balances', () => {
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ userAssets: evmAssets(90) });
  solanaBalances.setState({ data: balanceData('45') });
  expect(displayedBalance()).toBe('EUR 135');
  solanaBalances.setState({ data: balanceData('46') });
  expect(displayedBalance()).toBe('EUR 136');
});

it('preserves EVM-only behavior when Solana is disabled', () => {
  solanaAddress.setState(null, true);
  solanaBalances.setState({ data: undefined, isLoading: false });
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ userAssets: evmAssets(90), status: 'loading' });
  expect(displayedBalance()).toBe('EUR 90');
  useUserAssetsStore.setState({ userAssets: evmAssets(0) });
  expect(displayedBalance()).toBeNull();
});

it('updates the header on hide/unhide without removing cached Solana holdings', () => {
  const cached = solanaBalances.getState().data;
  expect(displayedBalance()).toBe('USD 150');

  useUserAssetsStore.setState({ hiddenAssets: new Set([SOL_ID]) });
  expect(displayedBalance()).toBe('USD 100');
  expect(solanaBalances.getState().data).toBe(cached);
  expect(cached?.balances.get(SOL_ID)?.value).toBe('50');

  useUserAssetsStore.setState({ hiddenAssets: new Set() });
  expect(displayedBalance()).toBe('USD 150');
  expect(solanaBalances.getState().data).toBe(cached);
});

it('excludes hidden SPL values precisely and keeps unpriced holdings', () => {
  const data = balanceData('0.3');
  data.balances.set(SOL_ID, { uniqueId: SOL_ID, value: '0.1' });
  data.balances.set(SPL_ID, { uniqueId: SPL_ID, value: '0.2' });
  data.balances.set('unpriced', { uniqueId: 'unpriced' });
  solanaBalances.setState({ data });
  useUserAssetsStore.setState({ userAssets: evmAssets(0) });
  expect(displayedBalance()).toBe('USD 0.3');

  useUserAssetsStore.setState({ hiddenAssets: new Set([SPL_ID]) });
  expect(displayedBalance()).toBe('USD 0.1');
  useUserAssetsStore.setState({ hiddenAssets: new Set([SOL_ID, SPL_ID]) });
  expect(displayedBalance()).toBe('USD 0');
  expect(solanaBalances.getState().data?.balances.size).toBe(3);
});
