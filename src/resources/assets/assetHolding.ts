import { normalizeAssetId } from '@/entities/assetId';
import { isSolanaAssetId } from '@/features/solana/core/assetId';
import { selectSolanaBalance, useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { useUserAssetsStore } from '@/state/assets/userAssets';

export function selectEvmHolding(state: ReturnType<typeof useUserAssetsStore.getState>, uniqueId: string | undefined) {
  return uniqueId !== undefined && !isSolanaAssetId(uniqueId) ? (state.getUserAsset(normalizeAssetId(uniqueId)) ?? undefined) : undefined;
}

export function selectSolanaHolding(state: ReturnType<typeof useSolanaWalletBalances.getState>, uniqueId: string | undefined) {
  return uniqueId !== undefined && isSolanaAssetId(uniqueId) ? selectSolanaBalance(state, uniqueId) : undefined;
}

/** Read the selected account's original holding without fetching or converting it. */
export function getAssetHolding(uniqueId: string | undefined) {
  return uniqueId !== undefined && isSolanaAssetId(uniqueId)
    ? selectSolanaHolding(useSolanaWalletBalances.getState(), uniqueId)
    : selectEvmHolding(useUserAssetsStore.getState(), uniqueId);
}
