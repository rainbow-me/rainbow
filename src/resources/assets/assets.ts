import { type AddressOrEth } from '@/__swaps__/types/assets';
import { getUniqueId } from '@/entities/assetId';
import { type AssetNetwork, type AssetNetworks } from '@/entities/assetNetworks';
import type { ParsedAddressAsset } from '@/entities/tokens';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type Asset, type NetworkMapping } from '@/features/positions/types/generated/transaction/transaction';
import { isNativeAsset } from '@/handlers/assets';
import { convertRawAmountToBalance } from '@/helpers/utilities';
import * as i18n from '@/languages';

import { type AddysAsset, type ParsedAsset } from './types';

function parseNetworks(networks: NetworkMapping[] | undefined): AssetNetworks {
  if (!networks) return {};
  const parsedNetworks: Record<string, AssetNetwork> = {};
  for (const network of networks) {
    parsedNetworks[network.chainId] = {
      address: (network.tokenMapping?.address || '') as AddressOrEth,
      decimals: network.tokenMapping?.decimals || 0,
    };
  }
  return parsedNetworks;
}

// We are still using the Addys version for claimable
export function parseAsset({
  address,
  asset,
}: {
  address: string;
  asset: AddysAsset & { networks: AssetNetworks };
}): ParsedAsset<ChainId> & { networks: AssetNetworks } {
  const network = asset?.network;
  const chainId = useBackendNetworksStore.getState().getChainsIdByName()[network];
  const mainnetAddress = asset?.networks?.[ChainId.mainnet]?.address;
  const uniqueId = getUniqueId(address, chainId);

  const parsedAsset = {
    address: address as AddressOrEth,
    color: asset?.colors?.primary,
    colors: asset.colors,
    chainId,
    chainName: network,
    decimals: asset?.decimals,
    id: address,
    icon_url: asset?.icon_url,
    isNativeAsset: isNativeAsset(address, chainId),
    name: asset?.name || i18n.t(i18n.l.account.unknown_token),
    mainnet_address: mainnetAddress as AddressOrEth | undefined,
    mainnetAddress: mainnetAddress as AddressOrEth | undefined,
    network,
    networks: asset.networks,
    price: asset?.price,
    symbol: asset?.symbol,
    type: asset?.type,
    uniqueId,
    transferable: asset?.transferable,
  };

  return parsedAsset;
}

export function parseGoldskyAsset({ address, asset }: { address: string; asset: Asset }): ParsedAsset<ChainId> {
  const network = asset?.network;
  const chainId = useBackendNetworksStore.getState().getChainsIdByName()[network];
  const mainnetAddress = asset?.networks?.[ChainId.mainnet]?.tokenMapping?.address;
  const uniqueId = getUniqueId(address, chainId);

  const parsedAsset = {
    address: address as AddressOrEth,
    color: asset?.colors?.primary,
    colors: asset.colors,
    chainId,
    chainName: network,
    decimals: asset?.decimals,
    id: address,
    icon_url: asset?.iconUrl,
    isNativeAsset: isNativeAsset(address, chainId),
    name: asset?.name || i18n.t(i18n.l.account.unknown_token),
    mainnet_address: mainnetAddress as AddressOrEth | undefined,
    mainnetAddress: mainnetAddress as AddressOrEth | undefined,
    network,
    networks: parseNetworks(asset?.networks),
    price: {
      value: parseFloat(asset?.price?.value || '0'),
      changed_at: asset?.price?.changedAt ? new Date(asset.price.changedAt).getTime() : undefined,
      relative_change_24h: asset?.price?.relativeChange24h ? Number(asset?.price?.relativeChange24h) : 0,
    },
    symbol: asset?.symbol,
    type: asset?.type,
    uniqueId,
    transferable: asset?.transferable,
  };

  return parsedAsset;
}

export function parseGoldskyAddressAsset({ assetData }: { assetData: { asset: Asset; quantity: string } }): ParsedAddressAsset<ChainId> {
  const asset = assetData?.asset;
  const quantity = assetData?.quantity;
  const address = assetData?.asset?.assetCode ?? '';

  const parsedAsset = parseGoldskyAsset({
    address,
    asset,
  });
  return {
    ...parsedAsset,
    balance: convertRawAmountToBalance(quantity, asset),
  };
}
