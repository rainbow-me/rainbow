import { type createBaseStore } from '@storesjs/stores';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type ParsedSearchAsset } from '@/__swaps__/types/assets';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { useSolanaBalancesAddress, useSolanaBalancesStore } from '@/features/solana/data/solanaBalancesStore';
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
  const { createBaseStore, createDerivedStore } = await import('@storesjs/stores');
  const { userAssetsStoreManager } = await import('@/state/assets/userAssetsStoreManager');
  const useSolanaBalancesAddress = createBaseStore<string | null>(() => 'solana-a');
  const useSolanaBalancesStore = createBaseStore(() => ({
    balancesByAddressAndCurrency: {} as Record<string, ReturnType<typeof balanceData>>,
  }));
  const useSolanaWalletBalances = createDerivedStore($ => {
    const address = $(useSolanaBalancesAddress);
    const currency = $(userAssetsStoreManager, state => state.currency);
    return {
      data: $(useSolanaBalancesStore, state => (address ? state.balancesByAddressAndCurrency[`${address}-${currency}`] : undefined)),
    };
  });
  return { useSolanaBalancesAddress, useSolanaBalancesStore, useSolanaWalletBalances };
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
const solanaBalances = useSolanaBalancesStore as unknown as ReturnType<
  typeof createBaseStore<{
    balancesByAddressAndCurrency: Record<string, ReturnType<typeof balanceData>>;
  }>
>;
const saveBalance = (data: ReturnType<typeof balanceData>) => {
  const address = solanaAddress.getState();
  if (!address) throw new Error('Expected selected Solana account');
  const currency = userAssetsStoreManager.getState().currency;
  solanaBalances.setState(state => ({
    balancesByAddressAndCurrency: { ...state.balancesByAddressAndCurrency, [`${address}-${currency}`]: data },
  }));
};
const currentData = () =>
  solanaBalances.getState().balancesByAddressAndCurrency[`${solanaAddress.getState()}-${userAssetsStoreManager.getState().currency}`];
const evmAssets = (amount: number) => {
  const uniqueId = 'eth_1' as ParsedSearchAsset['uniqueId'];
  const asset = { uniqueId, native: { balance: { amount: String(amount) } } } as ParsedSearchAsset;
  return new Map(amount ? [[uniqueId, asset]] : []);
};
const SOL_ID = `${NATIVE_SOL_ADDRESS}_1399811149`;
const SPL_ID = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263_1399811149';
const balanceData = (value: string) => ({
  balances: new Map<string, { uniqueId: string; native: { balance: { amount?: string; display: string } } }>([
    [SOL_ID, { uniqueId: SOL_ID, native: { balance: { amount: value, display: '' } } }],
  ]),
});

let unsubscribe: () => void;
const displayedBalance = () => {
  useLiveWalletBalance.flushUpdates();
  return useLiveWalletBalance.getState();
};

beforeEach(() => {
  useUserAssetsStore.setState({
    address: '0x1',
    userAssets: evmAssets(100),
    hiddenAssets: new Set(),
    status: 'success',
  });
  userAssetsStoreManager.setState({ currency: 'USD' });
  solanaAddress.setState('solana-a', true);
  solanaBalances.setState({ balancesByAddressAndCurrency: {} });
  saveBalance(balanceData('50'));
  unsubscribe = useLiveWalletBalance.subscribe(() => undefined);
  displayedBalance();
});
afterEach(() => unsubscribe());

it.each(['evm', 'solana'])('updates the currency immediately when %s finishes first', first => {
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ status: 'loading' });
  expect(displayedBalance()).toBe('EUR 100');

  if (first === 'evm') useUserAssetsStore.setState({ userAssets: evmAssets(90), status: 'success' });
  else saveBalance(balanceData('46'));
  expect(displayedBalance()).toBe(first === 'evm' ? 'EUR 90' : 'EUR 146');

  useUserAssetsStore.setState({ userAssets: evmAssets(90), status: 'success' });
  saveBalance(balanceData('46'));
  expect(displayedBalance()).toBe('EUR 136');
});

it('shows the available subtotal without a successful refresh, then accepts an empty balance', () => {
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ userAssets: evmAssets(90) });
  expect(displayedBalance()).toBe('EUR 90');
  saveBalance({ balances: new Map() });
  expect(displayedBalance()).toBe('EUR 90');
});

it('never carries a Solana balance into a different account', () => {
  solanaAddress.setState('solana-b', true);
  expect(displayedBalance()).toBe('USD 100');
  saveBalance(balanceData('10'));
  expect(displayedBalance()).toBe('USD 110');
});

it('uses a cached currency snapshot and continues updating same-currency balances', () => {
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ userAssets: evmAssets(90) });
  saveBalance(balanceData('45'));
  expect(displayedBalance()).toBe('EUR 135');
  saveBalance(balanceData('46'));
  expect(displayedBalance()).toBe('EUR 136');
});

it('preserves EVM-only behavior when Solana is disabled', () => {
  solanaAddress.setState(null, true);
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ userAssets: evmAssets(90), status: 'loading' });
  expect(displayedBalance()).toBe('EUR 90');
  useUserAssetsStore.setState({ userAssets: evmAssets(0) });
  expect(displayedBalance()).toBeNull();
});

it('updates the header on hide/unhide without removing cached Solana holdings', () => {
  const cached = currentData();
  expect(displayedBalance()).toBe('USD 150');

  useUserAssetsStore.setState({ hiddenAssets: new Set([SOL_ID]) });
  expect(displayedBalance()).toBe('USD 100');
  expect(currentData()).toBe(cached);
  expect(cached?.balances.get(SOL_ID)?.native.balance.amount).toBe('50');

  useUserAssetsStore.setState({ hiddenAssets: new Set() });
  expect(displayedBalance()).toBe('USD 150');
  expect(currentData()).toBe(cached);
});

it('excludes hidden SPL values precisely and keeps unpriced holdings', () => {
  const data = balanceData('0.3');
  data.balances.set(SOL_ID, { uniqueId: SOL_ID, native: { balance: { amount: '0.1', display: '' } } });
  data.balances.set(SPL_ID, { uniqueId: SPL_ID, native: { balance: { amount: '0.2', display: '' } } });
  data.balances.set('unpriced', { uniqueId: 'unpriced', native: { balance: { amount: undefined, display: '' } } });
  saveBalance(data);
  useUserAssetsStore.setState({ userAssets: evmAssets(0) });
  expect(displayedBalance()).toBe('USD 0.3');

  useUserAssetsStore.setState({ hiddenAssets: new Set([SPL_ID]) });
  expect(displayedBalance()).toBe('USD 0.1');
  useUserAssetsStore.setState({ hiddenAssets: new Set([SOL_ID, SPL_ID]) });
  expect(displayedBalance()).toBe('USD 0');
  expect(currentData()?.balances.size).toBe(3);
});

it('shows zero for a Solana-only wallet until the selected currency is available', () => {
  userAssetsStoreManager.setState({ currency: 'JPY' });
  useUserAssetsStore.setState({ userAssets: evmAssets(0) });
  expect(displayedBalance()).toBe('JPY 0');
});
