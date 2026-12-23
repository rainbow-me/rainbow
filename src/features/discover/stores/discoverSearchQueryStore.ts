import { createBaseStore, createDerivedStore, shallowEqual } from '@storesjs/stores';

import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { isEvmChainId, type SupportedChainId } from '@/features/network/types/supportedChainId';
import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { useTokenSearchV2EnabledStore } from '@/features/token-search/data/tokenSearch';

type DiscoverSearchQueryState = {
  isSearching: boolean;
  searchQuery: string;
  selectedChainId: SupportedChainId | undefined;
};

export const useDiscoverSearchQueryStore = createBaseStore<DiscoverSearchQueryState>(() => ({
  isSearching: false,
  searchQuery: '',
  selectedChainId: undefined,
}));

export const useDiscoverSearchChainIds = createDerivedStore(
  $ => {
    const solanaEnabled = $(useIsSolanaEnabled) && $(useTokenSearchV2EnabledStore);
    return $(useBackendNetworksStore, state => state.getTokenSearchSupportedChainIds()).filter(
      chainId => isEvmChainId(chainId) || solanaEnabled
    );
  },
  { equalityFn: shallowEqual }
);

export const useDiscoverSearchChainId = createDerivedStore($ => {
  const selected = $(useDiscoverSearchQueryStore, state => state.selectedChainId);
  const enabled = $(useTokenSearchV2EnabledStore);
  const chains = $(useDiscoverSearchChainIds);
  return enabled && selected !== undefined && chains.includes(selected) ? selected : undefined;
});
