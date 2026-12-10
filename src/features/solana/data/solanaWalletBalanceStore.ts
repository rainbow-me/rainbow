import { createDerivedStore } from '@storesjs/stores';

import { useCurrencyConversionStore } from '@/features/currency/stores/currencyConversionStore';
import { NativeCurrencyKeys } from '@/features/currency/types';
import { add, divide, multiply } from '@/helpers/utilities';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';

import { useSolanaBalancesAddress, useSolanaBalancesStore, type SolanaBalancesData } from './solanaBalancesStore';

export function getVisibleBalance(data: SolanaBalancesData, hiddenAssets: ReadonlySet<string>): string {
  let balance = '0';
  for (const asset of data.balances.values()) {
    if (!hiddenAssets.has(asset.uniqueId)) balance = add(balance, asset.native.balance.amount ?? '0');
  }
  return balance;
}

export const useSolanaWalletBalance = createDerivedStore($ => {
  const address = $(useSolanaBalancesAddress);
  const currency = $(userAssetsStoreManager, state => state.currency);
  const hiddenAssets = $(useUserAssetsStore, state => state.hiddenAssets);
  if (!address) return undefined;

  const currentData = $(useSolanaBalancesStore, state => state.balancesByAddressAndCurrency[`${address}-${currency}`]);
  const sourceCurrency = currentData ? currency : $(useSolanaBalancesStore, state => state.lastSuccessfulCurrencyByAddress[address]);
  const data = currentData ?? $(useSolanaBalancesStore, state => state.balancesByAddressAndCurrency[`${address}-${sourceCurrency}`]);
  if (!data) return undefined;

  const balance = getVisibleBalance(data, hiddenAssets);
  if (sourceCurrency === currency || balance === '0') return balance;

  // Use real cached rates, including stale ones during refresh; getConversionRate falls back to 1.
  const sourceRate =
    sourceCurrency === NativeCurrencyKeys.USD
      ? 1
      : $(
          useCurrencyConversionStore,
          state => state.getCacheEntry({ toCurrency: sourceCurrency })?.data?.usdToNativeCurrencyConversionRate
        );
  const targetRate =
    currency === NativeCurrencyKeys.USD
      ? 1
      : $(useCurrencyConversionStore, state => state.getCacheEntry({ toCurrency: currency })?.data?.usdToNativeCurrencyConversionRate);
  if (sourceRate === undefined || targetRate === undefined) return undefined;
  return multiply(divide(balance, sourceRate), targetRate);
});
