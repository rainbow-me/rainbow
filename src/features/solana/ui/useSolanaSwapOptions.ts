import { useSwapsSearchStore } from '@/__swaps__/screens/Swap/resources/search/searchV2';
import { getUniqueId } from '@/entities/assetId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { SOLANA_SWAP_OUTPUTS } from '@/features/solana/core/defaultSwapAssets';
import { type SwapAsset } from '@/features/solana/core/swap';
import { toEvmSwapAsset } from '@/features/solana/data/evmSwapAsset';
import { useSolanaBalancesAddress, useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import {
  useSolanaInputSearchQuery,
  useSolanaInputTokenSearch,
  useSolanaOutputTokenSearch,
} from '@/features/solana/data/solanaTokenSearchStore';
import { useUserAssetsStore } from '@/state/assets/userAssets';

export function useSolanaSwapOptions(output: boolean, includeEvm = false) {
  const enabledAddress = useSolanaBalancesAddress();
  const data = useSolanaWalletBalances(state => state.data);
  const outputQuery = useSwapsSearchStore(state => state.searchQuery);
  const inputQuery = useSolanaInputSearchQuery();
  const useSearchStore = output ? useSolanaOutputTokenSearch : useSolanaInputTokenSearch;
  const query = (output ? outputQuery : inputQuery).trim();
  const results = useSearchStore(state => state.getCacheEntry({ query })?.data);
  const ownedEvmIds = useUserAssetsStore(
    state => (includeEvm ? [...state.userAssets.keys()] : []),
    (a, b) => a.length === b.length && a.every((id, index) => id === b[index])
  );
  const defaults: SwapAsset[] = [...SOLANA_SWAP_OUTPUTS];
  if (includeEvm)
    for (const id of ownedEvmIds) {
      const asset = useUserAssetsStore.getState().getUserAsset(id);
      if (asset) defaults.push(toEvmSwapAsset(asset));
    }
  const options = !enabledAddress
    ? []
    : (query ? (results ?? []) : defaults).filter(asset => {
        if (asset.chain === 'evm') return includeEvm && (output || !!useUserAssetsStore.getState().getUserAsset(asset.id));
        if (output) return true;
        const balance = data?.balances.get(
          getUniqueId(asset.asset.kind === 'native' ? 'So11111111111111111111111111111111111111111' : asset.asset.address, SOLANA_CHAIN_ID)
        );
        return !!balance;
      });
  return { query, options };
}
