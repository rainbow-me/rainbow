import { createBaseStore } from '@storesjs/stores';
import { type Address } from 'viem';

import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import type { ChainId } from '@/features/network/types/backendNetworks';

import type { Collection, NftsStoreType } from './types';

interface NftsStoreManagerState {
  address: Address | string | null;
  cachedStore: NftsStoreType | null;
}

export const nftsStoreManager = createBaseStore<NftsStoreManagerState>(
  () => ({
    address: null,
    cachedStore: null,
  }),
  {
    partialize: state => ({
      address: state.address,
    }),
    storageKey: 'nftsStoreManager',
    version: 1,
  }
);

/**
 * Reads a known collection without creating a store or switching the wallet that owns it.
 */
export function getCachedNftCollection(account: Address, chainId: ChainId, contract: Address): Collection | null {
  const { address, cachedStore } = nftsStoreManager.getState();
  if (!cachedStore || address?.toLowerCase() !== account.toLowerCase()) return null;

  const network = useBackendNetworksStore.getState().getChainsName()[chainId];
  return cachedStore.getState().getNftCollection(`${network}_${contract}`);
}
