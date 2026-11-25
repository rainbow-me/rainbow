import { createDerivedStore } from '@storesjs/stores';
import mapValues from 'lodash/mapValues';

import { convertAmountToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import { useAppSettingsStore } from '@/features/settings/data/appSettingsStore';
import { type RainbowAccount, type RainbowWallet } from '@/features/wallet/types';
import { subtract } from '@/helpers/utilities';
import { useHiddenAssetBalancesStore } from '@/state/wallets/hiddenAssetBalancesStore';
import { useWalletSummaryQueryStore } from '@/state/wallets/useWalletSummaryStore';
import { useWalletsStore } from '@/state/wallets/walletsStore';

type WalletBalance = {
  totalBalanceAmount: string;
  totalBalanceDisplay: string;
};

type ExtendedRainbowAccount = RainbowAccount & {
  balances?: WalletBalance;
  balancesMinusHiddenBalances?: string;
};

type ExtendedRainbowWallet = Omit<RainbowWallet, 'addresses'> & {
  addresses: ExtendedRainbowAccount[];
};

export type WalletWithBalancesAndNames = {
  [key: string]: ExtendedRainbowWallet;
};

export const useWalletsWithBalancesAndNames = createDerivedStore<WalletWithBalancesAndNames>(
  $ => {
    const currency = $(useAppSettingsStore, state => state.currency);
    const entries = $(useWalletSummaryQueryStore, state => state.entries)[currency];
    const wallets = $(useWalletsStore, state => state.wallets);

    if (!entries) return wallets;

    const { hiddenAssetBalances } = useHiddenAssetBalancesStore.getState();

    return mapValues(wallets, wallet => ({
      ...wallet,
      addresses: wallet.addresses.map(account => {
        const balance = entries[account.address.toLowerCase()]?.balance;
        if (!balance) return account;

        const totalBalanceAmount = ((balance.assetValue ?? 0) + (balance.positionsValue ?? 0) + (balance.claimablesValue ?? 0)).toString();

        return {
          ...account,
          balances: {
            totalBalanceAmount,
            totalBalanceDisplay: convertAmountToNativeDisplay(totalBalanceAmount, currency),
          },
          balancesMinusHiddenBalances: convertAmountToNativeDisplay(
            subtract(totalBalanceAmount, hiddenAssetBalances[account.address] ?? '0'),
            currency
          ),
        };
      }),
    }));
  },
  { lockDependencies: true }
);
