import { useMemo } from 'react';

import { type NativeCurrencyKey } from '@/features/currency/types';
import { isSolanaAssetId } from '@/features/solana/core/assetId';
import { toParsedSolanaAsset } from '@/features/solana/core/parsedAsset';
import { useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { selectSolanaHolding } from '@/resources/assets/assetHolding';
import { deepEqual } from '@/worklets/comparisons';

import useAccountAsset from './useAccountAsset';

export function useWalletAsset(uniqueId: string | undefined, nativeCurrency?: NativeCurrencyKey) {
  const isSolana = uniqueId !== undefined && isSolanaAssetId(uniqueId);
  const evmAsset = useAccountAsset(isSolana ? undefined : uniqueId, nativeCurrency);
  const solanaBalance = useSolanaWalletBalances(state => selectSolanaHolding(state, uniqueId), deepEqual);
  return useMemo(() => (isSolana ? solanaBalance && toParsedSolanaAsset(solanaBalance) : evmAsset), [evmAsset, isSolana, solanaBalance]);
}
