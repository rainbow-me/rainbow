import type { Address } from 'viem';

import { type SearchAsset, type SolanaSearchAsset } from '@/__swaps__/types/search';
import { type AssetNetworks } from '@/entities/assetNetworks';
import { type RainbowToken, type UnderlyingStock } from '@/entities/tokens';
import { type ChainId, type ChainName } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type SolanaAddress } from '@/features/solana/core/address';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { type TokenColors } from '@/graphql/__generated__/metadata';
import type { ETH_ADDRESS } from '@/references/constants';
import { type ResponseByTheme } from '@/theme/types';

export type AddressOrEth = Address | typeof ETH_ADDRESS;
export type SupportedAssetAddress = AddressOrEth | SolanaAddress;
export type AssetAddress<C extends SupportedChainId> = C extends typeof SOLANA_CHAIN_ID ? SolanaAddress : AddressOrEth;

export interface ExtendedAnimatedAssetWithColors extends ParsedSearchAsset {
  // colors
  color: ResponseByTheme<string>;
  shadowColor: ResponseByTheme<string>;
  mixedShadowColor: ResponseByTheme<string>;
  textColor: ResponseByTheme<string>;
  tintedBackgroundColor: ResponseByTheme<string>;
  highContrastColor: ResponseByTheme<string>;

  // total balance minus gas fee if native token
  maxSwappableAmount: string;

  // price information
  nativePrice: number | undefined;
}

export interface ParsedAsset {
  address: AddressOrEth;
  chainId: ChainId;
  chainName: string;
  colors?: Partial<TokenColors>;
  isNativeAsset: boolean;
  name: string;
  native: {
    price?: {
      change: string;
      amount: number;
      display: string;
    };
  };
  mainnetAddress?: AddressOrEth;
  price?: ZerionAssetPrice;
  symbol: string;
  uniqueId: UniqueId;
  decimals: number;
  icon_url?: string;
  type?: RainbowToken['type'];
  smallBalance?: boolean;
  underlyingStock?: UnderlyingStock;
  standard?: 'erc-721' | 'erc-1155';
  networks?: AssetNetworks;
  bridging?: {
    isBridgeable: boolean;
    networks: { [id in ChainId]?: { bridgeable?: boolean } };
  };
  updatedAt?: string;
}

export interface ParsedUserAsset extends ParsedAsset {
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
}

export type SearchAssetWithPrice = SearchAsset & ParsedAsset;
export type ParsedSearchAsset = SearchAsset & ParsedUserAsset;

export type ParsedAssetsDict = Record<UniqueId, ParsedUserAsset>;

export type ParsedAssetsDictByChain = Record<ChainId | number, ParsedAssetsDict>;

export interface ZerionAssetPrice {
  value: number;
  relative_change_24h?: number;
  changed_at?: number;
}

export type AssetApiResponse = {
  asset_code: AddressOrEth;
  bridging: {
    bridgeable: boolean;
    networks: { [id in ChainId]?: { bridgeable: boolean } };
  };
  decimals: number;
  icon_url: string;
  name: string;
  chain_id: number;
  price?: {
    value: number;
    changed_at: number;
    relative_change_24h: number;
  };
  symbol: string;
  colors?: { primary?: string; fallback?: string; shadow?: string };
  network?: ChainName;
  networks?: AssetNetworks;
  type?: AssetType;
  interface?: 'erc-721' | 'erc-1155';
};

export type AssetType = ProtocolType | 'nft';

export interface ZerionAsset {
  asset_code: AddressOrEth;
  colors?: {
    primary: string;
    fallback: string;
  };
  implementations?: Record<string, { address: Address | null; decimals: number }>;
  mainnet_address?: AddressOrEth;
  name: string;
  symbol: string;
  decimals: number;
  type?: AssetType;
  icon_url?: string;
  is_displayable?: boolean;
  is_verified?: boolean;
  price?: ZerionAssetPrice;
  network?: ChainName;
  isNativeAsset?: boolean;
  bridging: {
    bridgeable: boolean;
    networks: { [id in ChainId]?: { bridgeable: boolean } };
  };
  networks?: AssetNetworks;
  defi_position?: boolean;
}

// protocols https://github.com/rainbow-me/go-utils-lib/blob/master/pkg/enums/token_type.go#L44
export type ProtocolType =
  | 'aave-v2'
  | 'balancer'
  | 'curve'
  | 'compound'
  | 'compound-v3'
  | 'maker'
  | 'one-inch'
  | 'piedao-pool'
  | 'yearn'
  | 'yearn-v2'
  | 'uniswap-v2'
  | 'aave-v3'
  | 'harvest'
  | 'lido'
  | 'uniswap-v3'
  | 'convex'
  | 'convex-frax'
  | 'pancake-swap'
  | 'balancer-v2'
  | 'frax'
  | 'gmx'
  | 'aura'
  | 'pickle'
  | 'yearn-v3'
  | 'venus'
  | 'sushiswap'
  | 'native'
  | 'wrappedNative'
  | 'stablecoin'
  | 'rainbow';

export type AssetMetadata = {
  circulatingSupply: number;
  colors?: { primary: string; fallback?: string; shadow?: string };
  decimals: number;
  description: string;
  fullyDilutedValuation: number;
  iconUrl: string;
  marketCap: number;
  name: string;
  networks?: AssetNetworks;
  price: {
    value: number;
    relativeChange24h: number;
  };
  symbol: string;
  totalSupply: number;
  volume1d: number;
};

export type SolanaAssetId = `${SolanaAddress}_${typeof SOLANA_CHAIN_ID}`;
export type UniqueId = `${Address}_${ChainId}` | SolanaAssetId;

export type SelectedSwapAsset = (
  | ExtendedAnimatedAssetWithColors
  | (SolanaSearchAsset &
      Pick<
        ExtendedAnimatedAssetWithColors,
        | 'balance'
        | 'maxSwappableAmount'
        | 'nativePrice'
        | 'price'
        | 'color'
        | 'shadowColor'
        | 'mixedShadowColor'
        | 'textColor'
        | 'tintedBackgroundColor'
        | 'highContrastColor'
      >)
) & { swapIconUrls?: Record<16 | 36, string> };

export function isEvmSwapAsset(asset: SelectedSwapAsset): asset is ExtendedAnimatedAssetWithColors {
  'worklet';
  return asset.chainId !== SOLANA_CHAIN_ID;
}
