import { createBaseStore, createDerivedStore, createStoreActions } from '@storesjs/stores';

import { useWalletsStore } from '@/state/wallets/walletsStore';

export type ListSectionKey = 'positions' | 'claimables' | 'predictions';
export type ListSectionToggles = Record<ListSectionKey, boolean>;

const DEFAULT_TOGGLES: ListSectionToggles = {
  claimables: false,
  positions: false,
  predictions: false,
};

type ListSectionTogglesState = {
  togglesByWallet: Partial<Record<string, ListSectionToggles>>;
  getCurrentToggles: (accountAddress?: string) => ListSectionToggles;
  toggle: (section: ListSectionKey) => void;
};

/** Whether the wallet shows all tokens or only the preview. */
export const useShowAllTokens = createBaseStore(() => false);

export const useWalletListTogglesStore = createBaseStore<ListSectionTogglesState>(
  (set, get) => ({
    togglesByWallet: {},

    getCurrentToggles: accountAddress => {
      const address = accountAddress ?? useWalletsStore.getState().accountAddress;
      return get().togglesByWallet[address] ?? DEFAULT_TOGGLES;
    },

    toggle: section => {
      const accountAddress = useWalletsStore.getState().accountAddress;

      set(state => {
        const currentToggles = state.togglesByWallet[accountAddress] ?? DEFAULT_TOGGLES;
        return {
          togglesByWallet: {
            ...state.togglesByWallet,
            [accountAddress]: {
              ...currentToggles,
              [section]: !currentToggles[section],
            },
          },
        };
      });
    },
  }),

  { storageKey: 'listSectionTogglesStore' }
);

export const useCurrentWalletToggles = createDerivedStore(
  $ => {
    const accountAddress = $(useWalletsStore, state => state.accountAddress);
    const togglesByWallet = $(useWalletListTogglesStore, state => state.togglesByWallet);

    return togglesByWallet[accountAddress] ?? DEFAULT_TOGGLES;
  },
  { lockDependencies: true }
);

export const walletListTogglesActions = createStoreActions(useWalletListTogglesStore, {
  setShowAllTokens: (showAll: boolean) => useShowAllTokens.setState(showAll),
  toggleShowAllTokens: () => useShowAllTokens.setState(showAll => !showAll),
});
