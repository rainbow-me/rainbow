import { type Chain } from '@wagmi/chains';

import { type AddressOrEth, type AssetAddress } from '@/__swaps__/types/assets';
import { type AssetNetworks } from '@/entities/assetNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type TokenColors } from '@/graphql/__generated__/metadata';

import { type EthereumAddress } from './wallet';

export interface ZerionAssetPrice {
  value: number;
  relative_change_24h: number | null;
  changed_at: number;
}

export interface Asset<C extends SupportedChainId = SupportedChainId> {
  address: AssetAddress<C>;
  decimals: number;
  name: string;
  symbol: string;
}

export interface Token extends Asset {
  chainId: SupportedChainId;
}

export interface ZerionAsset {
  asset_code: string;
  name: string;
  symbol: string;
  decimals: number;
  type?: string;
  icon_url?: string | null;
  price?: ZerionAssetPrice | null;
}

export interface AssetContract {
  address?: string;
  name?: string;
  nft_version?: string;
  schema_name?: string;
  symbol?: string;
  total_supply?: number | null;
}

export type UnderlyingStock = {
  name: string;
  iconUrl: string | undefined;
};

// Represents fields in `RainbowToken` that are not present in `Asset`. These
// fields can be included in `ParsedAddressAsset`.
type RainbowTokenOwnFields = Omit<RainbowToken, keyof Asset>;

// `ParsedAddressAsset` extends both `Asset` as well as `Partial<RainbowTokenOwnFields>`
// since `parseAsset` loads token metadata and includes it in the resulting
// `ParsedAddressAsset`. The token metadata is of the type `RainbowToken`, but
// some fields overlap with the guaranteed `Asset` fields, so the
// `Partial<RainbowTokenOwnFields>` type is used.
export interface ParsedAddressAsset<C extends SupportedChainId = SupportedChainId> extends Asset<C>, Partial<RainbowTokenOwnFields> {
  balance?: {
    amount?: string;
    display?: string;
  };
  chainId: C;
  color?: string;
  colors?: TokenColors;
  icon_url?: string;
  price?: {
    changed_at?: number;
    relative_change_24h?: number;
    value?: number;
  };
  asset_contract?: AssetContract;
  type?: string;
  id?: string;
  uniqueId: string;
  native?: {
    balance?: {
      amount?: string;
      display?: string;
    };
    change?: string;
    price?: {
      amount?: string;
      display?: string;
    };
  };
  mainnet_address?: AddressOrEth;
  isNativeAsset?: boolean;
  network: string;
  underlyingStock?: UnderlyingStock;
  images?: {
    highResUrl?: string | null | undefined;
    lowResUrl?: string | null | undefined;
    mimeType?: string | null | undefined;
    animatedUrl?: string | null | undefined;
    animatedMimeType?: string | null | undefined;
  };
}

export interface SwappableAsset extends ParsedAddressAsset {
  native?: {
    price?: {
      amount?: string;
    };
  };
  implementations?: {
    [network: string]: { address: EthereumAddress; decimals: number };
  };
}

export interface TokenSearchNetwork {
  address: string;
  decimals: number;
}

export interface TokenSearchToken {
  decimals: number;
  highLiquidity: boolean;
  name: string;
  symbol: string;
  uniqueId: string;
  colors: { primary: string; fallback: string };
  icon_url: string;
  color: string;
  shadowColor: string;
  rainbowMetadataId: number;
  isRainbowCurated: boolean;
  isVerified: boolean;
  networks: {
    [chainId in Chain['id']]: TokenSearchNetwork;
  };
}

export interface RainbowToken<C extends SupportedChainId = SupportedChainId> extends Asset<C> {
  colors?: Partial<TokenColors>;
  chainId: C;
  color?: string;
  highLiquidity?: boolean;
  totalLiquidity?: number;
  favorite?: boolean;
  isRainbowCurated?: boolean;
  isVerified?: boolean;
  shadowColor?: string;
  uniqueId: string;
  type?: string;
  network?: string;
  mainnetAddress?: AddressOrEth;
  /** Legacy persisted metadata; new callers use mainnetAddress. */
  mainnet_address?: AddressOrEth;
  networks?: AssetNetworks;
  isNativeAsset?: boolean;
  icon_url?: string;
}

export interface IndexToken extends Asset {
  amount: string;
}

export interface TokenMetadata {
  address: EthereumAddress;
  name: string;
  symbol: string;
  color?: string;
  isRainbowCurated?: boolean;
  isVerified?: boolean;
  shadowColor?: string;
  chainId?: number;
  decimals?: number;
}
