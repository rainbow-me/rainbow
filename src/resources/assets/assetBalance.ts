import { type ParsedSearchAsset } from '@/__swaps__/types/assets';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { deepEqual } from '@/worklets/comparisons';

import { getAssetHolding, selectEvmHolding, selectSolanaHolding } from './assetHolding';

export type AssetBalanceReference = { uniqueId: string };
export type AssetBalance = { symbol: string | undefined; balance: { amount: string; display: string }; nativePrice: number | undefined };

function toAssetBalance(asset: ParsedSearchAsset | SolanaBalance | null | undefined): AssetBalance | undefined {
  if (!asset) return undefined;
  return { symbol: asset.symbol, balance: asset.balance, nativePrice: asset.native.price?.amount };
}

/** Read the selected account's matching-currency cache without fetching or copying holdings. */
export function getAssetBalance(asset: AssetBalanceReference): AssetBalance | undefined {
  return toAssetBalance(getAssetHolding(asset.uniqueId));
}

export function useAssetBalance(asset: AssetBalanceReference | null): AssetBalance | undefined {
  const evm = useUserAssetsStore(state => toAssetBalance(selectEvmHolding(state, asset?.uniqueId)), deepEqual);
  const solana = useSolanaWalletBalances(state => toAssetBalance(selectSolanaHolding(state, asset?.uniqueId)), deepEqual);
  return solana ?? evm;
}
