import { type createBaseStore } from '@storesjs/stores';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type ParsedSearchAsset } from '@/__swaps__/types/assets';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { useSolanaBalancesAddress, useSolanaBalancesStore } from '@/features/solana/data/solanaBalancesStore';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useLiveTokensStore } from '@/state/liveTokens/liveTokensStore';
import { type LiveTokensData, type TokenData } from '@/state/liveTokens/types';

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
  return { useLiveTokensStore: createBaseStore(() => ({ tokens: {} as LiveTokensData })) };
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
  const asset = { uniqueId, balance: { amount: '2' }, native: { balance: { amount: String(amount) } } } as ParsedSearchAsset;
  return new Map(amount ? [[uniqueId, asset]] : []);
};
const SOL_ID = `${NATIVE_SOL_ADDRESS}_1399811149`;
const SPL_ID = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263_1399811149';
const balanceData = (value: string | undefined, quantity = '2', uniqueId = SOL_ID) => ({
  balances: new Map<string, { uniqueId: string; balance: { amount: string }; native: { balance: { amount?: string; display: string } } }>([
    [uniqueId, { uniqueId, balance: { amount: quantity }, native: { balance: { amount: value, display: '' } } }],
  ]),
});

let unsubscribe: () => void;
const displayedBalance = () => {
  useLiveWalletBalance.flushUpdates();
  return useLiveWalletBalance.getState();
};

beforeEach(() => {
  useLiveTokensStore.setState({ tokens: {} });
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
  data.balances.set(SOL_ID, { uniqueId: SOL_ID, balance: { amount: '2' }, native: { balance: { amount: '0.1', display: '' } } });
  data.balances.set(SPL_ID, { uniqueId: SPL_ID, balance: { amount: '2' }, native: { balance: { amount: '0.2', display: '' } } });
  data.balances.set('unpriced', {
    uniqueId: 'unpriced',
    balance: { amount: '2' },
    native: { balance: { amount: undefined, display: '' } },
  });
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

const liveQuote = (
  price = '30',
  liquidityCap = '1000',
  status: TokenData['reliability']['status'] = 'PRICE_RELIABILITY_STATUS_TRUSTED'
): TokenData => ({
  price,
  reliability: { status, metadata: { liquidityCap } },
  change: { change5mPct: '0', change1hPct: '0', change4hPct: '0', change12hPct: '0', change24hPct: '0' },
  marketData: { circulatingMarketCap: '1000' },
  updateTime: '2026-12-17T00:00:00Z',
});

it.each([SOL_ID, SPL_ID])('applies trusted live prices, caps and hiding to %s without changing stored valuations', uniqueId => {
  saveBalance(balanceData('50', '2', uniqueId));
  const cached = currentData();
  expect(displayedBalance()).toBe('USD 150');
  useLiveTokensStore.setState({ tokens: { [uniqueId]: liveQuote() } });
  expect(displayedBalance()).toBe('USD 160');
  useLiveTokensStore.setState({ tokens: { [uniqueId]: liveQuote('30', '55') } });
  expect(displayedBalance()).toBe('USD 155');
  useUserAssetsStore.setState({ hiddenAssets: new Set([uniqueId]) });
  expect(displayedBalance()).toBe('USD 100');
  useUserAssetsStore.setState({ hiddenAssets: new Set() });
  expect(displayedBalance()).toBe('USD 155');
  useLiveTokensStore.setState({ tokens: { [uniqueId]: liveQuote('30', '55', 'PRICE_RELIABILITY_STATUS_NOT_TRUSTED') } });
  expect(displayedBalance()).toBe('USD 150');
  useLiveTokensStore.setState({ tokens: {} });
  expect(displayedBalance()).toBe('USD 150');
  expect(currentData()).toBe(cached);
});

it.each(['0', undefined])('reprices a Solana-only wallet with a %s fetched valuation', value => {
  useUserAssetsStore.setState({ userAssets: evmAssets(0) });
  saveBalance(balanceData(value));
  expect(displayedBalance()).toBe('USD 0');
  useLiveTokensStore.setState({ tokens: { [SOL_ID]: liveQuote() } });
  expect(displayedBalance()).toBe('USD 60');
});

it('keeps EVM live valuation unchanged in mixed and disabled-Solana wallets', () => {
  useLiveTokensStore.setState({ tokens: { eth_1: liveQuote('60'), [SOL_ID]: liveQuote() } });
  expect(displayedBalance()).toBe('USD 180');
  solanaAddress.setState(null, true);
  expect(displayedBalance()).toBe('USD 120');
  useLiveTokensStore.setState({ tokens: { eth_1: liveQuote('60', '110') } });
  expect(displayedBalance()).toBe('USD 110');
  useLiveTokensStore.setState({ tokens: { eth_1: liveQuote('60', '110', 'PRICE_RELIABILITY_STATUS_NOT_TRUSTED') } });
  expect(displayedBalance()).toBe('USD 100');
  useUserAssetsStore.setState({ hiddenAssets: new Set(['eth_1']) });
  expect(displayedBalance()).toBe('USD 0');
});

it('uses only the selected account holdings with cached quotes and restores a previous account', () => {
  useLiveTokensStore.setState({ tokens: { [SOL_ID]: liveQuote() } });
  expect(displayedBalance()).toBe('USD 160');
  solanaAddress.setState('solana-b', true);
  expect(displayedBalance()).toBe('USD 100');
  saveBalance(balanceData('10', '1'));
  expect(displayedBalance()).toBe('USD 130');
  solanaAddress.setState('solana-a', true);
  expect(displayedBalance()).toBe('USD 160');
});

it('requires a selected-currency snapshot before applying its live price and restores cached holdings', () => {
  useLiveTokensStore.setState({ tokens: { [SOL_ID]: liveQuote() } });
  expect(displayedBalance()).toBe('USD 160');
  userAssetsStoreManager.setState({ currency: 'EUR' });
  useUserAssetsStore.setState({ userAssets: evmAssets(90) });
  useLiveTokensStore.setState({ tokens: { [SOL_ID]: liveQuote('27') } });
  expect(displayedBalance()).toBe('EUR 90');
  saveBalance(balanceData('45'));
  expect(displayedBalance()).toBe('EUR 144');
  userAssetsStoreManager.setState({ currency: 'USD' });
  useUserAssetsStore.setState({ userAssets: evmAssets(100) });
  useLiveTokensStore.setState({ tokens: { [SOL_ID]: liveQuote() } });
  expect(displayedBalance()).toBe('USD 160');
});

it('recalculates against refreshed quantities without double-counting and clears a successful empty balance', () => {
  useLiveTokensStore.setState({ tokens: { [SOL_ID]: liveQuote() } });
  expect(displayedBalance()).toBe('USD 160');
  saveBalance(balanceData('70', '3'));
  expect(displayedBalance()).toBe('USD 190');
  saveBalance({ balances: new Map() });
  expect(displayedBalance()).toBe('USD 100');
});
