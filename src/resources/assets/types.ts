import { type RainbowToken } from '@/entities/tokens';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { type Network } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type TokenColors } from '@/graphql/__generated__/metadata';

export type AddysAccountAssetsResponse = {
  meta: AddysAccountAssetsMeta;
  payload: AddysAccountAssetsPayload;
};

export type AddysAccountAssetsMeta = {
  addresses: string[];
  addresses_with_errors: string[];
  chain_ids: number[];
  chain_ids_with_errors: number[];
  currency: NativeCurrencyKey;
  errors: string[];
  status: string;
};

export type AddysAccountAssetsPayload = {
  assets: AddysAddressAsset[];
};

export type AddysAddressAsset = {
  asset: AddysAsset;
  quantity: string;
};

export type AddysAsset = {
  asset_code: string;
  colors?: TokenColors;
  decimals: number;
  icon_url?: string;
  name: string;
  network: Network;
  networks?: Partial<Record<string, AddysNetworkDetails>>;
  price?: AddysAssetPrice;
  symbol: string;
  type?: string;
  transferable?: boolean;
};

export type AddysNetworkDetails = {
  address: string;
  decimals: number;
};

export type AddysAssetPrice = {
  changed_at: number;
  relative_change_24h: number;
  value: number;
};

export interface ParsedAsset<C extends SupportedChainId = SupportedChainId> extends RainbowToken<C> {
  colors?: TokenColors;
  chainName?: string;
  network: string;
  price?: {
    changed_at?: number;
    relative_change_24h?: number;
    value?: number;
  };
  images?: {
    highResUrl?: string | null | undefined;
    lowResUrl?: string | null | undefined;
    mimeType?: string | null | undefined;
    animatedUrl?: string | null | undefined;
    animatedMimeType?: string | null | undefined;
  };
}
