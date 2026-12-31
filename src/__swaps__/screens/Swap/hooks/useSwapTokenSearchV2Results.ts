import { useRef } from 'react';

import {
  isSwapTokenSearchV2Active,
  selectSwapTokenSearchChainId,
  selectSwapTokenSearchQuery,
  useSwapsSearchStore,
  useSwapTokenSearchStore,
} from '@/__swaps__/screens/Swap/resources/search/searchV2';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSolanaBalancesAddress } from '@/features/solana/data/solanaBalancesStore';
import { type SwapSearchResults } from '@/features/token-search/core/tokenSearch';
import { useTokenSearchV2EnabledStore } from '@/features/token-search/data/tokenSearch';
import { useSwapsStore } from '@/state/swaps/swapsStore';

/** Keep matching cached answers and previous typed results on the same chain while a new query loads. */
export function useSwapTokenSearchV2Results(): SwapSearchResults | null | undefined {
  const query = useSwapsSearchStore(selectSwapTokenSearchQuery);
  const chainId = useSwapsStore(selectSwapTokenSearchChainId);
  const includeSolana = !!useSolanaBalancesAddress();
  const isActive = isSwapTokenSearchV2Active(useTokenSearchV2EnabledStore(), chainId);
  const answered = useSwapTokenSearchStore(state => state.getCacheEntry({ query, chainId, includeSolana })?.data);
  // A failed request moves the store to its query, which has no data, so the last answer is kept here. It includes
  // answers served from the cache, which never reach the store's callbacks.
  const lastAnswered = useRef<{ chainId: SupportedChainId; includeSolana: boolean; isDefault: boolean; results: SwapSearchResults } | null>(
    null
  );

  if (!isActive || (!includeSolana && chainId === SOLANA_CHAIN_ID)) {
    lastAnswered.current = null;
    return undefined;
  }
  if (answered) {
    lastAnswered.current = { chainId, includeSolana, isDefault: !query, results: answered };
    return answered;
  }
  if (
    lastAnswered.current?.includeSolana !== includeSolana ||
    lastAnswered.current?.chainId !== chainId ||
    lastAnswered.current?.isDefault !== !query
  )
    lastAnswered.current = null;
  return lastAnswered.current?.results ?? null;
}
