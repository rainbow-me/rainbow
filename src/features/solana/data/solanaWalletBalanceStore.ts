import { createDerivedStore } from '@storesjs/stores';

import { add } from '@/helpers/utilities';
import { useUserAssetsStore } from '@/state/assets/userAssets';

import { useSolanaWalletBalances, type SolanaBalancesData } from './solanaBalancesStore';

export function getVisibleBalance(data: SolanaBalancesData, hiddenAssets: ReadonlySet<string>): string {
  let balance = '0';
  for (const asset of data.balances.values()) {
    if (!hiddenAssets.has(asset.uniqueId)) balance = add(balance, asset.native.balance.amount ?? '0');
  }
  return balance;
}

export const useSolanaWalletBalance = createDerivedStore(
  $ => {
    const data = $(useSolanaWalletBalances, state => state.data);
    const hiddenAssets = $(useUserAssetsStore, state => state.hiddenAssets);
    if (!data) return undefined;

    return getVisibleBalance(data, hiddenAssets);
  },
  { lockDependencies: true }
);
