import { address } from '@solana/addresses';

import { useSwapsSearchStore } from '@/__swaps__/screens/Swap/resources/search/searchV2';
import { type AddressOrEth } from '@/__swaps__/types/assets';
import { getUniqueId } from '@/entities/assetId';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { SOL, solanaToken, type SwapAsset } from '@/features/solana/core/swap';
import { useSolanaBalancesAddress, useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import {
  useSolanaInputSearchQuery,
  useSolanaInputTokenSearch,
  useSolanaOutputTokenSearch,
} from '@/features/solana/data/solanaTokenSearchStore';
import { toEvmSwapAsset } from '@/features/solana/data/swapAsset';
import { getFavoriteAssets, useFavorites } from '@/resources/favorites';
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
  const { favoritesMetadata } = useFavorites();
  const ownedAssets: SwapAsset[] = [];
  const favoriteAssets: SwapAsset[] = [];
  const supportedChains = useBackendNetworksStore.getState().getSupportedChainIds().filter(isEvmChainId);
  for (const token of getFavoriteAssets(favoritesMetadata)) {
    if (token.chainId === SOLANA_CHAIN_ID) {
      favoriteAssets.push({
        id: token.address,
        chain: 'solana',
        network: 'Solana',
        name: token.name,
        symbol: token.symbol,
        decimals: token.decimals,
        iconUrl: token.icon_url,
        isVerified: token.isVerified,
        asset: token.isNativeAsset ? SOL : solanaToken(address(token.address)),
      });
    } else if (includeEvm && output && supportedChains.includes(token.chainId)) {
      favoriteAssets.push(
        toEvmSwapAsset({
          ...token,
          chainId: token.chainId,
          address: token.address as AddressOrEth,
          mainnetAddress: token.mainnetAddress,
        })
      );
    }
  }
  if (includeEvm)
    for (const id of ownedEvmIds) {
      const asset = useUserAssetsStore.getState().getUserAsset(id);
      if (asset) ownedAssets.push(toEvmSwapAsset(asset));
    }
  const defaults = [...new Map([...favoriteAssets, ...ownedAssets].map(asset => [asset.id, asset])).values()];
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
