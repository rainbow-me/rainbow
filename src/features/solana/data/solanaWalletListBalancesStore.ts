import { createDerivedStore } from '@storesjs/stores';

import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { solanaAccountId, useAccountMetadataStore } from '@/features/wallet/data/stores/accountMetadataStore';
import { getHiddenAssetsForAddress, useUserAssetsStore } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useWalletsStore } from '@/state/wallets/walletsStore';
import { deepEqual } from '@/worklets/comparisons';

import { useSolanaBalancesStore } from './solanaBalancesStore';
import { getVisibleBalance } from './solanaWalletBalanceStore';

export const useSolanaWalletListBalances = createDerivedStore(
  $ => {
    const balances: Record<string, string> = {};
    if (!$(useIsSolanaEnabled)) return balances;
    const wallets = $(useWalletsStore, state => state.wallets);
    const currency = $(userAssetsStoreManager, state => state.currency);
    const activeAddress = $(useUserAssetsStore, state => state.address);
    const activeHiddenAssets = $(useUserAssetsStore, state => state.hiddenAssets);

    for (const wallet of Object.values(wallets)) {
      for (const account of wallet.addresses) {
        const accountId = solanaAccountId(wallet.id, account.index);
        const solanaAddress = $(useAccountMetadataStore, state => state.accounts[accountId]?.address);
        if (!solanaAddress) continue;
        const data = $(useSolanaBalancesStore, state => state.balancesByAddressAndCurrency[`${solanaAddress}-${currency}`]);
        if (!data) continue;
        const hiddenAssets = account.address === activeAddress ? activeHiddenAssets : getHiddenAssetsForAddress(account.address);
        balances[accountId] = getVisibleBalance(data, hiddenAssets);
      }
    }
    return balances;
  },
  { equalityFn: deepEqual }
);
