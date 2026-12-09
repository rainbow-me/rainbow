import { createQueryStore, createStoreActions } from '@storesjs/stores';
import isEqual from 'react-fast-compare';
import type { Address } from 'viem';
import { arc } from 'viem/chains';

import { IS_TEST } from '@/env';
import { GasSpeed } from '@/features/gas/types/gasSpeed';
import { type SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { time } from '@/framework/core/utils/time';
import { useConnectedToAnvilStore } from '@/state/connectedToAnvil';
import globalColors from '@/styles/colors';

import { fetchBackendNetworks, type BackendNetworksResponse } from '../api/fetchBackendNetworks';
import buildTimeNetworks from '../constants/networks.json';
import { SOLANA_NETWORK } from '../constants/solanaNetwork';
import { chainAnvil, chainAnvilOptimism, ChainId, type BackendNetwork, type BackendNetworkServices } from '../types/backendNetworks';
import { type SupportedBackendNetwork } from '../types/supportedBackendNetwork';
import { isEvmChainId, type SupportedChainId } from '../types/supportedChainId';
import { filterSupportedNetworks, transformBackendNetworksToChains } from '../utils/transformBackendNetworks';

const INITIAL_BACKEND_NETWORKS = prepareBackendNetworks(buildTimeNetworks.networks as BackendNetwork<SupportedChainId>[]);
const DEFAULT_PRIVATE_MEMPOOL_TIMEOUT = time.minutes(2);

const NATIVE_ASSET_ERC20_ADDRESSES = {
  [arc.id]: '0x3600000000000000000000000000000000000000',
} satisfies Partial<Record<ChainId, Address>>;

export interface BackendNetworksState {
  backendNetworks: BackendNetwork<SupportedChainId>[];

  getSupportedChains: () => SupportedBackendNetwork[];
  getSortedSupportedChainIds: () => SupportedChainId[];

  getDefaultChains: () => { [C in SupportedChainId]: SupportedBackendNetwork<C> };
  getSupportedChainIds: () => SupportedChainId[];
  getSupportedMainnetChains: () => SupportedBackendNetwork[];
  getSupportedMainnetChainIds: () => SupportedChainId[];
  getNeedsL1SecurityFeeChains: () => SupportedChainId[];
  getChainsNativeAsset: () => { [C in SupportedChainId]: BackendNetwork<C>['nativeAsset'] };
  getNativeAsset: (chainId: ChainId) => BackendNetwork['nativeAsset'];
  getChainsLabel: () => Record<SupportedChainId, string>;
  getChainsPrivateMempoolTimeout: () => Record<SupportedChainId, number>;
  getChainsName: () => Record<SupportedChainId, string>;
  getChainsBadge: () => Record<SupportedChainId, string>;
  getChainsIdByName: () => Record<string, SupportedChainId>;

  getColorsForChainId: (chainId: SupportedChainId, isDarkMode: boolean) => string;

  getChainsGasSpeeds: () => Record<SupportedChainId, GasSpeed[]>;
  getChainsPollingInterval: () => Record<SupportedChainId, number>;

  filterChainIdsByService: (servicePath: (services: BackendNetworkServices) => boolean) => SupportedChainId[];

  getMeteorologySupportedChainIds: () => SupportedChainId[];
  getSwapSupportedChainIds: () => SupportedChainId[];
  getSwapExactOutputSupportedChainIds: () => SupportedChainId[];
  getBridgeExactOutputSupportedChainIds: () => SupportedChainId[];
  getNotificationsSupportedChainIds: () => SupportedChainId[];
  getApprovalsSupportedChainIds: () => SupportedChainId[];
  getTransactionsSupportedChainIds: () => SupportedChainId[];
  getSupportedAssetsChainIds: () => SupportedChainId[];
  getSupportedPositionsChainIds: () => SupportedChainId[];
  getTokenSearchSupportedChainIds: () => SupportedChainId[];
  getNftSupportedChainIds: () => SupportedChainId[];
  getFlashbotsSupportedChainIds: () => SupportedChainId[];
  getTokenLauncherSupportedChainIds: () => SupportedChainId[];
  getInteractionsWithSupportedChainIds: () => SupportedChainId[];
  getShouldDefaultToFastGasChainIds: () => SupportedChainId[];
  getSponsorshipEligibleChainIds: () => SupportedChainId[];

  getChainGasUnits: <C extends SupportedChainId = ChainId>(chainId?: C) => BackendNetwork<C>['gasUnits'];
  getChainSimulationSupport: (chainId: SupportedChainId) => BackendNetworkServices['simulation'];
  getChainDefaultRpc: <C extends SupportedChainId>(chainId: C) => C extends typeof SOLANA_CHAIN_ID ? string | undefined : string;
  disableSponsorshipUntilNextFetch: (chainId: SupportedChainId) => void;
  isSponsorshipEligible: (chainId: SupportedChainId) => boolean;
}

function createSelector<T>(
  selectorFn: (networks: BackendNetwork<SupportedChainId>[], transformed: SupportedBackendNetwork[]) => T
): () => T {
  const uninitialized = Symbol();
  let cachedResult: T | typeof uninitialized = uninitialized;
  let memoizedFn: ((networks: BackendNetwork<SupportedChainId>[], transformed: SupportedBackendNetwork[]) => T) | null = null;
  let lastNetworks: BackendNetwork<SupportedChainId>[] | null = null;

  return () => {
    const { backendNetworks } = useBackendNetworksStore.getState();

    if (cachedResult !== uninitialized && lastNetworks === backendNetworks) {
      return cachedResult;
    }

    if (lastNetworks !== backendNetworks) lastNetworks = backendNetworks;
    if (!memoizedFn) memoizedFn = selectorFn;

    const { networks, chains } = getNetworkViews(backendNetworks);
    cachedResult = memoizedFn(networks, chains);
    return cachedResult;
  };
}

function createParameterizedSelector<T, Args extends unknown[]>(
  selectorFn: (networks: BackendNetwork<SupportedChainId>[], transformed: SupportedBackendNetwork[]) => (...args: Args) => T
): (...args: Args) => T {
  const uninitialized = Symbol();
  let cachedResult: T | typeof uninitialized = uninitialized;
  let lastArgs: Args | null = null;
  let memoizedFn: ((...args: Args) => T) | null = null;
  let lastNetworks: BackendNetwork<SupportedChainId>[] | null = null;

  return (...args: Args) => {
    const { backendNetworks } = useBackendNetworksStore.getState();
    const argsChanged = !lastArgs || args.length !== lastArgs.length || args.some((arg, i) => arg !== lastArgs?.[i]);

    if (cachedResult !== uninitialized && lastNetworks === backendNetworks && !argsChanged) {
      return cachedResult;
    }

    if (!memoizedFn || lastNetworks !== backendNetworks) {
      lastNetworks = backendNetworks;
      const { networks, chains } = getNetworkViews(backendNetworks);
      memoizedFn = selectorFn(networks, chains);
    }

    lastArgs = args;
    cachedResult = memoizedFn(...args);
    return cachedResult;
  };
}

export const useBackendNetworksStore = createQueryStore<BackendNetworksResponse, never, BackendNetworksState, BackendNetworksResponse>(
  {
    fetcher: fetchBackendNetworks,
    setData: ({ data, set }) => {
      set(state => {
        const networks = prepareBackendNetworks(data.networks);
        if (isEqual(state.backendNetworks, networks)) return state;
        return { backendNetworks: networks };
      });
    },
    staleTime: time.minutes(30),
  },

  (set, get) => ({
    backendNetworks: INITIAL_BACKEND_NETWORKS,

    getSupportedChains: createSelector((_, transformed) => {
      return IS_TEST ? [...transformed, chainAnvil, chainAnvilOptimism] : transformed;
    }),

    getSortedSupportedChainIds: createSelector((_, transformed) => {
      const allChains = IS_TEST ? [...transformed, chainAnvil, chainAnvilOptimism] : transformed;
      return allChains.sort((a, b) => a.name.localeCompare(b.name)).map(c => c.id);
    }),

    getDefaultChains: createSelector((_, transformed) => {
      const allChains = IS_TEST ? [...transformed, chainAnvil, chainAnvilOptimism] : transformed;
      return allChains.reduce(
        (acc, chain) => {
          Object.assign(acc, { [chain.id]: chain });
          return acc;
        },
        {} as { [C in SupportedChainId]: SupportedBackendNetwork<C> }
      );
    }),

    getSupportedChainIds: createSelector((_, transformed) => {
      const allChains = IS_TEST ? [...transformed, chainAnvil, chainAnvilOptimism] : transformed;
      return allChains.map(chain => chain.id);
    }),

    getSupportedMainnetChains: createSelector((_, transformed) => {
      const allChains = IS_TEST ? [...transformed, chainAnvil, chainAnvilOptimism] : transformed;
      return allChains.filter(chain => !chain.testnet);
    }),

    getSupportedMainnetChainIds: createSelector((_, transformed) => {
      const allChains = IS_TEST ? [...transformed, chainAnvil, chainAnvilOptimism] : transformed;
      return allChains.filter(chain => !chain.testnet).map(chain => chain.id);
    }),

    getNeedsL1SecurityFeeChains: createSelector(networks =>
      networks
        .filter((backendNetwork: BackendNetwork<SupportedChainId>) => backendNetwork.opStack)
        .map((backendNetwork: BackendNetwork<SupportedChainId>) => toChainId(backendNetwork.id))
    ),

    getChainsNativeAsset: createSelector(networks => {
      const addresses: Partial<Record<SupportedChainId, Address>> = NATIVE_ASSET_ERC20_ADDRESSES;

      return networks.reduce(
        (assets, { id, nativeAsset }) => {
          const chainId = toChainId(id);
          const erc20Address = addresses[chainId];

          Object.assign(assets, { [chainId]: erc20Address && !nativeAsset.erc20Address ? { ...nativeAsset, erc20Address } : nativeAsset });
          return assets;
        },
        {} as { [C in SupportedChainId]: BackendNetwork<C>['nativeAsset'] }
      );
    }),

    getNativeAsset: chainId => get().getChainsNativeAsset()[chainId],

    getChainsLabel: createSelector(networks =>
      networks.reduce(
        (acc, backendNetwork) => {
          acc[toChainId(backendNetwork.id)] = backendNetwork.label;
          return acc;
        },
        {} as Record<SupportedChainId, string>
      )
    ),

    getChainsPrivateMempoolTimeout: createSelector(networks =>
      networks.reduce(
        (acc, backendNetwork) => {
          acc[toChainId(backendNetwork.id)] = backendNetwork.privateMempoolTimeout || DEFAULT_PRIVATE_MEMPOOL_TIMEOUT;
          return acc;
        },
        {} as Record<SupportedChainId, number>
      )
    ),

    getChainsName: createSelector(networks =>
      networks.reduce(
        (acc, backendNetwork) => {
          acc[toChainId(backendNetwork.id)] = backendNetwork.name;
          return acc;
        },
        {} as Record<SupportedChainId, string>
      )
    ),

    getChainsBadge: createSelector(networks =>
      networks.reduce(
        (acc, backendNetwork) => {
          acc[toChainId(backendNetwork.id)] = backendNetwork.icons.badgeURL;
          return acc;
        },
        {} as Record<SupportedChainId, string>
      )
    ),

    getChainsIdByName: createSelector(networks =>
      networks.reduce(
        (acc, backendNetwork) => {
          acc[backendNetwork.name] = toChainId(backendNetwork.id);
          return acc;
        },
        {} as Record<string, SupportedChainId>
      )
    ),

    getColorsForChainId: createParameterizedSelector(networks => (chainId: SupportedChainId, isDarkMode: boolean) => {
      const colors = networks.find(chain => +chain.id === chainId)?.colors;
      if (!colors) {
        return isDarkMode ? globalColors.white : globalColors.black;
      }
      return isDarkMode ? colors.dark : colors.light;
    }),

    getChainsGasSpeeds: createSelector(networks => {
      return networks.reduce(
        (acc, backendNetwork): Record<SupportedChainId, GasSpeed[]> => {
          const chainId = toChainId(backendNetwork.id);
          acc[chainId] = isEvmChainId(chainId) ? getDefaultGasSpeeds(chainId) : [];
          return acc;
        },
        {} as Record<SupportedChainId, GasSpeed[]>
      );
    }),

    getChainsPollingInterval: createSelector(networks => {
      return networks.reduce(
        (acc, backendNetwork) => {
          const chainId = toChainId(backendNetwork.id);
          acc[chainId] = getDefaultPollingInterval(chainId);
          return acc;
        },
        {} as Record<SupportedChainId, number>
      );
    }),

    filterChainIdsByService: createParameterizedSelector(
      networks => (servicePath: (services: BackendNetworkServices) => boolean) =>
        networks.filter(network => servicePath(network.enabledServices)).map(network => toChainId(network.id))
    ),

    getMeteorologySupportedChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.meteorology.enabled).map(network => toChainId(network.id))
    ),

    getSwapSupportedChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.swap.enabled).map(network => toChainId(network.id))
    ),

    getSwapExactOutputSupportedChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.swap.swapExactOutput).map(network => toChainId(network.id))
    ),

    getBridgeExactOutputSupportedChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.swap.bridgeExactOutput).map(network => toChainId(network.id))
    ),

    getNotificationsSupportedChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.notifications.enabled).map(network => toChainId(network.id))
    ),

    getApprovalsSupportedChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.addys.approvals).map(network => toChainId(network.id))
    ),

    getTransactionsSupportedChainIds: createSelector(networks =>
      networks.filter(network => !network.testnet && network.enabledServices.addys.transactions).map(network => toChainId(network.id))
    ),

    getSupportedAssetsChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.addys.assets).map(network => toChainId(network.id))
    ),

    getSupportedPositionsChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.addys.positions).map(network => toChainId(network.id))
    ),

    getTokenSearchSupportedChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.tokenSearch.enabled).map(network => toChainId(network.id))
    ),

    getNftSupportedChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.nftProxy.enabled).map(network => toChainId(network.id))
    ),

    getTokenLauncherSupportedChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.launcher?.v1?.enabled).map(network => toChainId(network.id))
    ),

    getInteractionsWithSupportedChainIds: createSelector(networks =>
      networks.filter(network => network.enabledServices.addys.interactionsWith).map(network => toChainId(network.id))
    ),

    getFlashbotsSupportedChainIds: createSelector(() => [ChainId.mainnet]),

    getShouldDefaultToFastGasChainIds: createSelector(() => [ChainId.mainnet, ChainId.polygon, ChainId.goerli]),

    getSponsorshipEligibleChainIds: createSelector(networks =>
      networks.filter(isSponsorshipEligibleNetwork).map(network => toChainId(network.id))
    ),

    isSponsorshipEligible: (chainId: SupportedChainId) => {
      return get().getSponsorshipEligibleChainIds().includes(chainId);
    },

    disableSponsorshipUntilNextFetch: (chainId: SupportedChainId) => {
      set(state => {
        const network = state.backendNetworks.find(network => toChainId(network.id) === chainId);
        if (!network || !isSponsorshipEligibleNetwork(network)) return state;

        return {
          backendNetworks: state.backendNetworks.map(existingNetwork =>
            existingNetwork === network
              ? { ...network, enabledServices: { ...network.enabledServices, sponsorship: { enabled: false } } }
              : existingNetwork
          ),
        };
      });
    },

    getChainGasUnits: createParameterizedSelector(
      networks =>
        <C extends SupportedChainId = ChainId>(chainId?: C): BackendNetwork<C>['gasUnits'] => {
          const chainsGasUnits = networks.reduce(
            (acc, backendNetwork) => {
              acc[toChainId(backendNetwork.id)] = backendNetwork.gasUnits;
              return acc;
            },
            {} as Record<number, BackendNetwork<SupportedChainId>['gasUnits']>
          );

          return (
            chainId && !isEvmChainId(chainId)
              ? chainsGasUnits[chainId]
              : (chainId ? chainsGasUnits[chainId] : undefined) || chainsGasUnits[ChainId.mainnet]
          ) as BackendNetwork<C>['gasUnits'];
        }
    ),

    getChainSimulationSupport: (chainId: SupportedChainId) =>
      get().backendNetworks.find(network => toChainId(network.id) === chainId)?.enabledServices.simulation,

    getChainDefaultRpc: createParameterizedSelector(() => <C extends SupportedChainId>(chainId: C) => {
      const defaultChains = get().getDefaultChains();
      switch (chainId) {
        case ChainId.mainnet:
          return useConnectedToAnvilStore.getState().connectedToAnvil
            ? chainAnvil.rpcUrls.default.http[0]
            : defaultChains[ChainId.mainnet].rpcUrls.default.http[0];
        default:
          return defaultChains[chainId].rpcUrls?.default.http[0] as C extends typeof SOLANA_CHAIN_ID ? string | undefined : string;
      }
    }),
  }),

  {
    partialize: state => ({ backendNetworks: state.backendNetworks }),
    merge: (persisted, current) => ({
      ...current,
      ...persisted,
      backendNetworks: prepareBackendNetworks(persisted?.backendNetworks ?? current.backendNetworks),
    }),
    storageKey: 'backendNetworks',
    version: 1,
  }
);

export const backendNetworksActions = createStoreActions(useBackendNetworksStore);

/** -----------------------------------------------------------------------------------
 *  Backend networks helper functions.
 *  Some of these defaults, e.g. gas speeds, should eventually come from the backend.
 * ------------------------------------------------------------------------------------*/

function toChainId(id: string): SupportedChainId {
  return parseInt(id, 10) as SupportedChainId;
}

function isSponsorshipEligibleNetwork(network: BackendNetwork<SupportedChainId>): boolean {
  const backendData = network.enabledServices.sponsorship;
  if (backendData) return backendData.enabled;

  switch (toChainId(network.id)) {
    case ChainId.mainnet:
      return false;
    default:
      return true;
  }
}

function getDefaultGasSpeeds(chainId: SupportedChainId): GasSpeed[] {
  switch (chainId) {
    case ChainId.bsc:
    case ChainId.goerli:
    case ChainId.polygon:
      return [GasSpeed.NORMAL, GasSpeed.FAST, GasSpeed.URGENT];
    case ChainId.gnosis:
      return [GasSpeed.NORMAL];
    default:
      return [GasSpeed.NORMAL, GasSpeed.FAST, GasSpeed.URGENT, GasSpeed.CUSTOM];
  }
}

function getDefaultPollingInterval(chainId: SupportedChainId): number {
  switch (chainId) {
    case ChainId.polygon:
      return 2_000;
    case ChainId.arbitrum:
    case ChainId.bsc:
      return 3_000;
    default:
      return 5_000;
  }
}

function prepareBackendNetworks(networks: BackendNetwork<SupportedChainId>[]): BackendNetwork<SupportedChainId>[] {
  const supported = filterSupportedNetworks(networks);
  return supported.some(network => network.id === SOLANA_NETWORK.id) ? supported : [...supported, SOLANA_NETWORK];
}

let lastNetworkSource: BackendNetwork<SupportedChainId>[] | undefined;
let networkViews: { networks: BackendNetwork<SupportedChainId>[]; chains: SupportedBackendNetwork[] };

function getNetworkViews(source: BackendNetwork<SupportedChainId>[]) {
  if (lastNetworkSource !== source) {
    networkViews = { networks: source, chains: transformBackendNetworksToChains(source) };
    lastNetworkSource = source;
  }
  return networkViews;
}
