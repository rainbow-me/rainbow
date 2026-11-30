import { type OptionallyPersistedStore, type QueryStoreState } from '@storesjs/stores';
import { type Address, type Prettify } from 'viem';

import { type ParsedSearchAsset, type UniqueId, type UserAssetFilter } from '@/__swaps__/types/assets';
import type { ParsedAddressAsset } from '@/entities/tokens';
import type { SupportedCurrencyKey } from '@/features/currency/supportedCurrencies';
import { type ChainId } from '@/features/network/types/backendNetworks';

import { type LiveTokensData } from '../liveTokens/types';
import { type UserAssetsStateToPersist } from './persistence';

export type UserAssetsStoreType = OptionallyPersistedStore<
  QueryStoreState<FetchedUserAssetsData, UserAssetsParams, UserAssetsState>,
  UserAssetsStateToPersist
>;

export type UserAssetsRouter = UserAssetsStoreType & {
  getState(address?: Address | string): QueryEnabledUserAssetsState;
  setState(
    partial:
      | QueryEnabledUserAssetsState
      | Partial<QueryEnabledUserAssetsState>
      | ((state: QueryEnabledUserAssetsState) => QueryEnabledUserAssetsState | Partial<QueryEnabledUserAssetsState>),
    replace?: boolean,
    address?: Address | string
  ): void;
};

export type FetchedUserAssetsData = {
  chainIdsWithErrors: ChainId[] | null;
  userAssets: UserAsset[] | null;
} | null;

export type HighestValueAssetOptions = {
  /** Restricts search to native assets or prefers native assets when available. */
  nativeAsset?: 'preferred' | 'required';
  /** Chain to prioritize, if assets are available on the specified chain. */
  preferredChainId?: ChainId;
};

export type UserAssetsParams = {
  address: Address | string;
  currency: SupportedCurrencyKey;
  testnetMode: boolean;
};

export type QueryEnabledUserAssetsState = ReturnType<UserAssetsStoreType['getState']>;

export interface UserAssetsState {
  address: Address | string;
  chainBalances: Map<ChainId, number>;
  currentAbortController: AbortController;
  filter: UserAssetFilter;
  hiddenAssets: Set<UniqueId>;
  hiddenAssetsBalance: string | null;
  idsByChain: Map<UserAssetFilter, UniqueId[]>;
  inputSearchQuery: string;
  legacyUserAssets: ParsedAddressAsset[];
  searchCache: Map<string, UniqueId[]>;
  userAssets: Map<UniqueId, ParsedSearchAsset>;
  getBalanceSortedChainList: () => ChainId[];
  getChainsWithBalance: () => ChainId[];
  getFilteredUserAssetIds: () => UniqueId[];
  getHiddenAssetsIds: () => UniqueId[];
  getHighestValueAsset: (options?: Prettify<HighestValueAssetOptions>) => ParsedSearchAsset | null;
  getLegacyUserAsset: (uniqueId: UniqueId) => ParsedAddressAsset | null;
  getNativeAssetForChain: (chainId: ChainId) => ParsedSearchAsset | null;
  getTotalBalance: () => number;
  getUserAsset: (uniqueId: UniqueId) => ParsedSearchAsset | null;
  getUserAssets: () => ParsedSearchAsset[];
  selectUserAssetIds: (selector: (asset: ParsedSearchAsset) => boolean, filter?: UserAssetFilter) => Generator<UniqueId, void, unknown>;
  selectUserAssets: (selector: (asset: ParsedSearchAsset) => boolean) => Generator<[UniqueId, ParsedSearchAsset], void, unknown>;
  setHiddenAssets: (uniqueIds: UniqueId[]) => void;
  setSearchCache: (queryKey: string, filteredIds: UniqueId[]) => void;
  setSearchQuery: (query: string) => void;
  updateTokens: (tokens: LiveTokensData) => void;
  reprocessAssetsData: () => void;
}

export type Asset = {
  address: string;
  chainId: number;
  name: string;
  symbol: string;
  decimals: number;
  type: string;
  iconUrl?: string;
  network: string;
  verified: boolean;
  transferable: boolean;
  probableSpam?: boolean;
  creationDate?: string;
  assetClass?: 'ASSET_CLASS_CRYPTO' | 'ASSET_CLASS_STABLECOIN' | 'ASSET_CLASS_TOKENIZED_EQUITY';
  underlyingAsset?: {
    name: string;
    ticker?: string;
    iconUrl?: string;
  };
  colors: {
    primary: string;
    fallback?: string;
  };
  price: {
    value: number;
    changedAt: number;
    relativeChange24h: number;
  };
  networks?: Record<
    string,
    {
      address: string;
      decimals: number;
    }
  >;
  bridging: {
    bridgeable: boolean;
    networks: Record<
      string,
      {
        bridgeable: boolean;
      }
    >;
  };
};

// same structre as ParsedAsset & ParsedUserAsset
export type EnrichedAsset = Asset & {
  balance: {
    amount: string;
    display: string;
  };
  native: {
    balance: {
      amount: string;
      display: string;
    };
    price?: {
      change: string;
      amount: number;
      display: string;
    };
  };
};

export type UserAsset = {
  asset: Asset;
  quantity: string;
  updatedAt: string;
  value: string;
  smallBalance?: boolean;
};

export type EnrichedUserAsset = UserAsset & {
  asset: EnrichedAsset;
};

export type GetAssetsResponse = {
  metadata: {
    requestTime: string;
    responseTime: string;
    requestId: string;
    currency: string;
    success: boolean;
    chainIdsWithErrors?: ChainId[];
  };
  result?: Record<string, UserAsset>;
  errors: { chainId: ChainId; error: string }[];
};
