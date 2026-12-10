import { createDerivedStore, createQueryStore } from '@storesjs/stores';

import { type SupportedCurrencyKey } from '@/features/currency/supportedCurrencies';
import { type SolanaAddress } from '@/features/solana/core/address';
import { type SolanaBalance, type SolanaBalances } from '@/features/solana/core/balances';
import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { solanaAccountId, useAccountMetadataStore } from '@/features/wallet/data/stores/accountMetadataStore';
import { time } from '@/framework/core/utils/time';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useWalletsStore } from '@/state/wallets/walletsStore';
import { deepEqual } from '@/worklets/comparisons';

import { fetchSolanaBalances } from './fetchSolanaBalances';

export const useSolanaBalancesAddress = createDerivedStore($ => {
  const enabled = $(useIsSolanaEnabled);
  if (!enabled) return null;
  const walletId = $(useWalletsStore, state => state.selected?.id);
  if (!walletId) return null;
  const normalizedEvmAddress = $(useWalletsStore, state => state.accountAddress.toLowerCase());
  const accounts = $(useWalletsStore, state => state.wallets[walletId]?.addresses);
  const account = accounts?.find(item => item.address.toLowerCase() === normalizedEvmAddress);
  if (!account) return null;
  const accountId = solanaAccountId(walletId, account.index);
  return $(useAccountMetadataStore, state => state.accounts[accountId]?.address ?? null);
});

type Params = { address: SolanaAddress | null; currency: SupportedCurrencyKey };

export type SolanaBalancesData = Omit<SolanaBalances, 'balances'> & {
  balances: Map<string, SolanaBalance>;
};

type SolanaBalancesState = {
  balancesByAddressAndCurrency: Record<string, SolanaBalancesData>;
  lastSuccessfulCurrencyByAddress: Record<string, SupportedCurrencyKey>;
};

export const useSolanaBalancesStore = createQueryStore<
  SolanaBalances | null,
  Params,
  SolanaBalancesState,
  SolanaBalancesData | null,
  SolanaBalancesState
>(
  {
    params: {
      address: $ => $(useSolanaBalancesAddress),
      currency: $ => $(userAssetsStoreManager).currency,
    },
    enabled: $ => !!$(useSolanaBalancesAddress),
    fetcher: (params, abortController) => {
      if (!params.address || params.address !== useSolanaBalancesAddress.getState()) return Promise.resolve(null);
      return fetchSolanaBalances(params.address, params.currency, abortController);
    },
    transform: data => {
      if (!data) return null;
      return {
        ...data,
        balances: new Map(data.balances.map(balance => [balance.uniqueId, balance])),
      };
    },
    setData: ({ data, params, set }) => {
      if (data)
        set(state => ({
          balancesByAddressAndCurrency: { ...state.balancesByAddressAndCurrency, [`${data.address}-${data.currency}`]: data },
          lastSuccessfulCurrencyByAddress: { ...state.lastSuccessfulCurrencyByAddress, [data.address]: params.currency },
        }));
    },
    keepPreviousData: true,
    staleTime: time.minutes(1),
  },
  () => ({ balancesByAddressAndCurrency: {}, lastSuccessfulCurrencyByAddress: {} }),
  {
    partialize: state => ({
      balancesByAddressAndCurrency: state.balancesByAddressAndCurrency,
      lastSuccessfulCurrencyByAddress: state.lastSuccessfulCurrencyByAddress,
    }),
    storageKey: 'solanaBalances',
    version: 1,
  }
);

export const useSolanaWalletBalances = createDerivedStore($ => {
  const solanaAddress = $(useSolanaBalancesAddress);
  const currency = $(userAssetsStoreManager).currency;
  const data = $(useSolanaBalancesStore, state =>
    solanaAddress ? state.balancesByAddressAndCurrency[`${solanaAddress}-${currency}`] : undefined
  );
  const isInitialLoad = $(useSolanaBalancesStore, state => state.getStatus('isInitialLoad'));
  return { data, isLoading: !!solanaAddress && data === undefined && isInitialLoad, currency };
});

export const useSolanaBalanceList = createDerivedStore<Pick<SolanaBalance, 'uniqueId' | 'native'>[]>(
  $ => {
    const balances = $(useSolanaWalletBalances, state => state.data?.balances);
    return balances ? Array.from(balances.values(), ({ uniqueId, native }) => ({ uniqueId, native })) : [];
  },
  { equalityFn: deepEqual, lockDependencies: true }
);

export function selectSolanaBalance(state: ReturnType<typeof useSolanaWalletBalances.getState>, uniqueId: string) {
  return state.data?.balances.get(uniqueId);
}
