import { createBaseStore } from '@storesjs/stores';

import { analytics } from '@/analytics';
import { logger } from '@/logger';
import { useNonceStore } from '@/state/nonces';

import { ChainId } from '../types/backendNetworks';
import { type SupportedChainId } from '../types/supportedChainId';

export const defaultPinnedNetworks = [ChainId.base, ChainId.mainnet, ChainId.optimism, ChainId.arbitrum, ChainId.polygon, ChainId.zora];

function getMostUsedChains() {
  try {
    const noncesByAddress = useNonceStore.getState().nonces;
    const summedNoncesByChainId: Record<string, number> = {};
    for (const addressNonces of Object.values(noncesByAddress)) {
      for (const [chainId, { currentNonce }] of Object.entries(addressNonces)) {
        summedNoncesByChainId[chainId] ??= 0;
        summedNoncesByChainId[chainId] += currentNonce || 0;
      }
    }

    const mostUsedNetworks = Object.entries(summedNoncesByChainId)
      .sort((a, b) => b[1] - a[1])
      .map(([chainId]) => parseInt(chainId));

    return mostUsedNetworks.length ? mostUsedNetworks.slice(0, 5) : defaultPinnedNetworks;
  } catch (error) {
    logger.warn('[networkSwitcher]: Error getting most used chains', { error });
    return defaultPinnedNetworks;
  }
}

export const networkSwitcherStore = createBaseStore<{
  pinnedNetworks: SupportedChainId[];
  searchQuery: string;
}>(() => ({ pinnedNetworks: getMostUsedChains().slice(0, 5), searchQuery: '' }), {
  storageKey: 'network-switcher',
  version: 0,
  partialize(state) {
    return {
      pinnedNetworks: state.pinnedNetworks,
    };
  },
  onRehydrateStorage(state) {
    // if we are missing pinned networks, use the user most used chains
    if (state.pinnedNetworks.length === 0) {
      const mostUsedNetworks = getMostUsedChains();
      state.pinnedNetworks = mostUsedNetworks.slice(0, 5);
      analytics.identify({ mostUsedNetworks: mostUsedNetworks.filter(Boolean) });
    }
  },
});

export const customizeNetworksBannerStore = createBaseStore<{
  dismissedAt: number; // timestamp
}>(() => ({ dismissedAt: 0 }), {
  storageKey: 'CustomizeNetworksBanner',
  version: 0,
});

const twoWeeks = 1000 * 60 * 60 * 24 * 7 * 2;
export const shouldShowCustomizeNetworksBanner = (dismissedAt: number) => Date.now() - dismissedAt > twoWeeks;
export const dismissCustomizeNetworksBanner = () => {
  customizeNetworksBannerStore.setState({ dismissedAt: Date.now() });
};
