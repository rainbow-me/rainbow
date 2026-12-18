import { type AddressOrEth, type ParsedAsset, type UniqueId } from '@/__swaps__/types/assets';
import { type AssetNetworks } from '@/entities/assetNetworks';
import { type RainbowToken } from '@/entities/tokens';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { type SolanaAddress } from '@/features/solana/core/address';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { type TokenColors } from '@/graphql/__generated__/metadata';

export type TokenSearchAssetKey = keyof ParsedAsset;

export type TokenSearchThreshold = 'CONTAINS' | 'CASE_SENSITIVE_EQUAL';

export type TokenSearchListId = 'highLiquidityAssets' | 'lowLiquidityAssets' | 'verifiedAssets';

interface Market {
  market_cap: {
    value: number;
  };
  volume_24h: number;
  circulating_supply: number;
}

export type SearchAsset = {
  address: AddressOrEth;
  chainId: ChainId;
  colors?: Partial<TokenColors>;
  decimals: number;
  highLiquidity: boolean;
  icon_url?: string;
  isPopular?: boolean;
  isRainbowCurated: boolean;
  isNativeAsset?: boolean;
  isVerified: boolean;
  mainnetAddress?: AddressOrEth;
  market?: Market;
  name: string;
  networks: AssetNetworks;
  rainbowMetadataId?: number;
  sectionId?: AssetToBuySectionId;
  symbol: string;
  type?: RainbowToken['type'];
  uniqueId: UniqueId;
  chainName?: string;
};

export type SolanaSearchAsset = Omit<SearchAsset, 'address' | 'chainId'> & { address: SolanaAddress; chainId: typeof SOLANA_CHAIN_ID };
export type SwapTokenListAsset = Omit<SearchAsset, 'address' | 'chainId'> & Pick<RainbowToken, 'address' | 'chainId'>;

export function isEvmSearchAsset(asset: SwapTokenListAsset): asset is SearchAsset {
  return asset.chainId !== SOLANA_CHAIN_ID;
}

export function isSolanaSearchAsset(asset: SwapTokenListAsset): asset is SolanaSearchAsset {
  return asset.chainId === SOLANA_CHAIN_ID;
}

export type AssetToBuySectionId = 'bridge' | 'recent' | 'favorites' | 'verified' | 'unverified' | 'other_networks' | 'popular';

export interface AssetToBuySection {
  data: SearchAsset[];
  id: AssetToBuySectionId;
}

export type HeaderItem = { listItemType: 'header'; id: AssetToBuySectionId; data: SwapTokenListAsset[] };
export type CoinRowItem = SwapTokenListAsset & { listItemType: 'coinRow'; sectionId: AssetToBuySectionId };
export type TokenToBuyListItem = HeaderItem | CoinRowItem;
