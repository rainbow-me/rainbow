import { useMemo } from 'react';

import { type NativeCurrencyKey } from '@/features/currency/types';
import { isSolanaAssetId } from '@/features/solana/core/assetId';
import { toParsedSolanaAsset } from '@/features/solana/core/parsedAsset';
import { selectSolanaBalance, useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { deepEqual } from '@/worklets/comparisons';

import useAccountAsset from './useAccountAsset';

export function useWalletAsset(uniqueId: string | undefined, nativeCurrency?: NativeCurrencyKey) {
  const isSolana = uniqueId !== undefined && isSolanaAssetId(uniqueId);
  const evmAsset = useAccountAsset(isSolana ? undefined : uniqueId, nativeCurrency);
  const solanaBalance = useSolanaWalletBalances(state => (isSolana ? selectSolanaBalance(state, uniqueId) : undefined), deepEqual);
  return useMemo(
    () => (isSolana ? solanaBalance && toParsedSolanaAsset(solanaBalance) : evmAsset),
    [evmAsset, isSolana, solanaBalance]
  );
}
