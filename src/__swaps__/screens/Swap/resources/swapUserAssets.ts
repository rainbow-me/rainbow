import { createDerivedStore } from '@storesjs/stores';
import BigNumber from 'bignumber.js';

import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSolanaBalancesAddress, useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { useSolanaWalletBalance } from '@/features/solana/data/solanaWalletBalanceStore';
import { userAssetsActions, useUserAssetsStore } from '@/state/assets/userAssets';
import { createUserAssetSearch, useUserAssetsSearchStore } from '@/state/assets/userAssetsSearch';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';

export type SwapHolding = SwapTokenListAsset & Pick<SolanaBalance, 'balance' | 'native'>;

const useSolanaSwapHoldings = createDerivedStore(
  $ => {
    const solana = $(useSolanaWalletBalances, state => state.data?.balances);
    const holdings = new Map<string, SwapHolding>();
    for (const balance of solana?.values() ?? []) {
      holdings.set(balance.uniqueId, {
        ...balance,
        name: balance.name ?? '',
        symbol: balance.symbol ?? '',
        isVerified: false,
        highLiquidity: false,
        isRainbowCurated: false,
        networks: { [SOLANA_CHAIN_ID]: { address: balance.address, decimals: balance.decimals } },
      });
    }
    return holdings;
  },
  { lockDependencies: true }
);

export function combineSwapHoldings(
  evm: ReadonlyMap<string, SwapHolding>,
  solana: ReadonlyMap<string, SwapHolding> | undefined
): ReadonlyMap<string, SwapHolding> {
  if (!solana?.size) return evm;
  const holdings = [...evm.values(), ...solana.values()];
  holdings.sort((a, b) => new BigNumber(b.native.balance.amount ?? -1).comparedTo(a.native.balance.amount ?? -1) || 0);
  return new Map(holdings.map(asset => [asset.uniqueId, asset]));
}

export const useSwapHoldings = createDerivedStore(
  $ => {
    const evm = $(useUserAssetsStore, state => state.userAssets);
    const enabledAddress = $(useSolanaBalancesAddress);
    const solana = $(useSolanaSwapHoldings);
    return combineSwapHoldings(evm, enabledAddress ? solana : undefined);
  },
  { lockDependencies: true }
);

const useSwapHoldingSearch = createDerivedStore(
  $ =>
    createUserAssetSearch(
      $(userAssetsStoreManager, state => state.currency),
      $(useUserAssetsStore, state => state.hiddenAssets),
      $(useSwapHoldings)
    ),
  { lockDependencies: true }
);

export const useSwapHoldingSearchResults = createDerivedStore(
  $ => {
    const search = $(useSwapHoldingSearch, state => state.search);
    const chain = $(useUserAssetsSearchStore, state => state.chainFilter);
    const query = $(useUserAssetsSearchStore, state => state.searchQuery);
    return search(chain, query);
  },
  { lockDependencies: true }
);

export function getSwapChainList(output: boolean): SupportedChainId[] {
  const evm = output ? userAssetsActions.getBalanceSortedChainList() : userAssetsActions.getChainsWithBalance();
  if (!useSolanaBalancesAddress.getState()) return evm;
  const solanaValue = new BigNumber(useSolanaWalletBalance.getState() ?? 0);
  if (!output && !solanaValue.gt(0)) return evm;
  const balances = useUserAssetsStore.getState().chainBalances;
  const index = evm.findIndex(chain => solanaValue.gt(balances.get(chain) ?? 0));
  const chains: SupportedChainId[] = [...evm];
  chains.splice(index < 0 ? chains.length : index, 0, SOLANA_CHAIN_ID);
  return chains;
}
