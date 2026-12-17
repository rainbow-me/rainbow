import { createBaseStore, type StorageValue } from '@storesjs/stores';
import { uniqBy } from 'lodash';

import { INITIAL_SLIDER_POSITION } from '@/__swaps__/screens/Swap/constants';
import { type ExtendedAnimatedAssetWithColors } from '@/__swaps__/types/assets';
import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { type RecentSwap } from '@/__swaps__/types/swap';
import { clamp, getDefaultSlippage } from '@/__swaps__/utils/swaps';
import { normalizeAssetId } from '@/entities/assetId';
import { getRemoteConfig } from '@/features/config/stores/remoteConfig';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type EstimateRewardResult } from '@/features/rnbw-rewards/utils/estimateReward';
import { time } from '@/framework/core/utils/time';
import { logger, RainbowError } from '@/logger';
import { type CrosschainQuote, type Quote, type QuoteError, type Source } from '@rainbow-me/swaps';

export interface SwapsState {
  // assets
  inputAsset: ExtendedAnimatedAssetWithColors | null;
  outputAsset: ExtendedAnimatedAssetWithColors | null;

  // core swaps state
  isSwapsOpen: boolean;
  setIsSwapsOpen: (isSwapsOpen: boolean) => void;
  percentageToSell: number; // Value between 0 and 1, e.g., 0.5, 0.1, 0.25
  setPercentageToSell: (percentageToSell: number) => void; // Accepts values from 0 to 1
  quote: Quote | CrosschainQuote | QuoteError | null;
  rewardsEstimate: EstimateRewardResult | null;
  selectedOutputChainId: SupportedChainId;

  // settings
  slippage: string;
  setSlippage: (slippage: string) => void;
  source: Source | 'auto';
  setSource: (source: Source | 'auto') => void;

  // recent swaps
  addRecentSwap: (asset: SwapTokenListAsset) => void;
  getRecentSwapsByChain: (chainId?: SupportedChainId) => RecentSwap[];
  latestSwapAt: Map<SupportedChainId, number>;
  recentSwaps: Map<SupportedChainId, RecentSwap[]>;

  // degen mode
  degenMode: boolean;
  setDegenMode: (degenMode: boolean) => void;

  // preferred network
  preferredNetwork: ChainId | undefined;
  setPreferredNetwork: (preferredNetwork: ChainId | undefined) => void;
}

type SwapsStateToPersist = Pick<
  SwapsState,
  'degenMode' | 'latestSwapAt' | 'preferredNetwork' | 'recentSwaps' | 'selectedOutputChainId' | 'source'
>;

type PersistedSwapsState = Omit<SwapsStateToPersist, 'latestSwapAt' | 'recentSwaps'> & {
  latestSwapAt: Array<[SupportedChainId, number]>;
  recentSwaps: Array<[SupportedChainId, RecentSwap[]]>;
};

function serialize({ state, version }: StorageValue<SwapsStateToPersist>): string {
  try {
    const transformedStateToPersist: PersistedSwapsState = {
      ...state,
      latestSwapAt: state.latestSwapAt ? Array.from(state.latestSwapAt) : [],
      recentSwaps: state.recentSwaps ? Array.from(state.recentSwaps) : [],
    };

    return JSON.stringify({
      state: transformedStateToPersist,
      version,
    });
  } catch (error) {
    logger.error(new RainbowError(`[swapsStore]: Failed to serialize state for swaps storage`), { error });
    throw error;
  }
}

function deserialize<SerializedState>(serializedState: SerializedState): StorageValue<SwapsStateToPersist> {
  let parsedState: { state: PersistedSwapsState; version: number };
  try {
    if (typeof serializedState !== 'string') throw new Error('Expected string serialized state');
    parsedState = JSON.parse(serializedState);
  } catch (error) {
    logger.error(new RainbowError(`[swapsStore]: Failed to parse serialized state from swaps storage`), { error });
    throw error;
  }

  const { state, version } = parsedState;

  let recentSwaps = new Map<SupportedChainId, RecentSwap[]>();
  try {
    if (state.recentSwaps) {
      // Entries saved before EVM IDs were lowercased can differ from the current ID, or repeat a token, by casing alone
      recentSwaps = new Map(
        state.recentSwaps.map(([chainId, swaps]) => [
          chainId,
          uniqBy(
            swaps.map(swap => ({ ...swap, uniqueId: normalizeAssetId(swap.uniqueId) })),
            'uniqueId'
          ),
        ])
      );
    }
  } catch (error) {
    logger.error(new RainbowError(`[swapsStore]: Failed to convert recentSwaps from swaps storage`), { error });
  }

  let latestSwapAt: Map<SupportedChainId, number> = new Map();
  try {
    if (state.latestSwapAt) {
      latestSwapAt = new Map(state.latestSwapAt);
    }
  } catch (error) {
    logger.error(new RainbowError(`[swapsStore]: Failed to convert latestSwapAt from swaps storage`), { error });
  }

  return {
    state: {
      ...state,
      latestSwapAt,
      recentSwaps,
    },
    version,
  };
}

export const swapsStore = createBaseStore<SwapsState, SwapsStateToPersist>(
  (set, get) => ({
    isSwapsOpen: false,
    setIsSwapsOpen: (isSwapsOpen: boolean) => set(state => (state.isSwapsOpen !== isSwapsOpen ? { isSwapsOpen } : state)),

    inputAsset: null,
    outputAsset: null,

    quote: null,
    rewardsEstimate: null,

    selectedOutputChainId: ChainId.mainnet,

    percentageToSell: INITIAL_SLIDER_POSITION,
    setPercentageToSell: (percentageToSell: number) =>
      set(state => (state.percentageToSell !== percentageToSell ? { percentageToSell: clamp(percentageToSell, 0, 1) } : state)),
    slippage: getDefaultSlippage(ChainId.mainnet, getRemoteConfig().default_slippage_bips_chainId),
    setSlippage: (slippage: string) => set(state => (state.slippage !== slippage ? { slippage } : state)),
    source: 'auto',
    setSource: (source: Source | 'auto') => set(state => (state.source !== source ? { source } : state)),

    degenMode: true,
    setDegenMode: (degenMode: boolean) => set({ degenMode }),
    preferredNetwork: undefined,
    setPreferredNetwork: (preferredNetwork: ChainId | undefined) => set({ preferredNetwork }),

    latestSwapAt: new Map(),
    recentSwaps: new Map(),
    getRecentSwapsByChain: (chainId = get().selectedOutputChainId) => get().recentSwaps.get(chainId) || [],

    addRecentSwap(asset) {
      const { recentSwaps, latestSwapAt } = get();
      const now = Date.now();
      const chainId = asset.chainId;
      const chainSwaps = recentSwaps.get(chainId) || [];

      // Remove any existing entries of the same asset
      const uniqueId = normalizeAssetId(asset.uniqueId);
      const filteredSwaps = chainSwaps.filter(swap => normalizeAssetId(swap.uniqueId) !== uniqueId);

      const updatedSwaps = [{ ...asset, swappedAt: now }, ...filteredSwaps].slice(0, 3);
      recentSwaps.set(chainId, updatedSwaps);
      latestSwapAt.set(chainId, now);

      set({
        recentSwaps: new Map(recentSwaps),
        latestSwapAt: new Map(latestSwapAt),
      });
    },
  }),
  {
    deserializer: deserialize,
    partialize(state) {
      return {
        degenMode: state.degenMode,
        preferredNetwork: state.preferredNetwork,
        selectedOutputChainId: state.selectedOutputChainId,
        source: state.source,
        latestSwapAt: state.latestSwapAt,
        recentSwaps: state.recentSwaps,
      } satisfies SwapsStateToPersist;
    },
    serializer: serialize,
    persistThrottleMs: time.seconds(5),
    storageKey: 'swapsStore',
    version: 2,
  }
);

export const useSwapsStore = swapsStore;
