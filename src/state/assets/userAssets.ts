import { createStoreActions, createVirtualStore, type SetStateArgs } from '@storesjs/stores';
import type { Address } from 'viem';

import { type UniqueId } from '@/__swaps__/types/assets';
import { rainbowStorage } from '@/state/internal/rainbowStorage';
import { useWalletsStore } from '@/state/wallets/walletsStore';

import { createUserAssetsStore } from './createUserAssetsStore';
import { deserializeUserAssetsState } from './persistence';
import type { QueryEnabledUserAssetsState } from './types';

const inactiveHiddenAssets = new Map<string, ReadonlySet<UniqueId>>();
const EMPTY_HIDDEN_ASSETS: ReadonlySet<UniqueId> = new Set();
let activeStore: ReturnType<typeof createUserAssetsStore> | undefined;

export const useUserAssetsStore = createVirtualStore(
  $ => {
    const address = $(useWalletsStore, s => s.accountAddress);
    if (activeStore) {
      const previous = activeStore.getState();
      // Persistence is debounced; retain preferences before the virtual store replaces this account.
      inactiveHiddenAssets.set(previous.address, previous.hiddenAssets);
    }
    activeStore = createUserAssetsStore(address);
    return activeStore;
  },
  getStore => ({
    getState: (address?: Address) => getStoreForAddress(getStore, address).getState(),
    setState: (...args: SetStateArgs<QueryEnabledUserAssetsState, [address?: Address]>) => {
      const [update, replace, address] = args;
      const store = getStoreForAddress(getStore, address);
      return replace ? store.setState(update, replace) : store.setState(update);
    },
  })
);

export const userAssetsActions = createStoreActions(useUserAssetsStore);

function getStoreForAddress(getStore: () => ReturnType<typeof createUserAssetsStore>, address?: Address) {
  const store = getStore();
  if (!address || store.getState().address === address) return store;
  return createUserAssetsStore(address);
}

export function getHiddenAssetsForAddress(address: string): ReadonlySet<UniqueId> {
  const activeState = activeStore?.getState();
  if (activeState?.address === address) return activeState.hiddenAssets;
  const hiddenAssets = inactiveHiddenAssets.get(address);
  if (hiddenAssets) return hiddenAssets;

  const saved = rainbowStorage.get(`userAssets_${address}`);
  if (!saved) return EMPTY_HIDDEN_ASSETS;
  try {
    return deserializeUserAssetsState(saved).state.hiddenAssets ?? EMPTY_HIDDEN_ASSETS;
  } catch {
    // The deserializer logs invalid storage, matching the active store's hydration fallback.
    return EMPTY_HIDDEN_ASSETS;
  }
}
