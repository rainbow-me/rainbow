import { uniqBy } from 'lodash';
import { type Address } from 'viem';

import { type SearchAsset } from '@/__swaps__/types/search';
import { getUniqueId } from '@/entities/assetId';
import { getEvmAssetNetwork } from '@/entities/assetNetworks';
import { ChainId } from '@/features/network/types/backendNetworks';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { isNativeAsset } from '@/handlers/assets';

export function parseTokenSearchResults(assets: SearchAsset[], chainId?: ChainId): SearchAsset[] {
  const results: SearchAsset[] = [];

  if (chainId !== undefined) {
    for (const asset of assets) {
      const assetNetworks = asset.networks;
      const mainnetInfo = getEvmAssetNetwork(assetNetworks, ChainId.mainnet);
      const networkInfo = getEvmAssetNetwork(assetNetworks, chainId);
      const address = networkInfo ? networkInfo.address : asset.address;
      const uniqueId = getUniqueId(address, chainId);

      results.push({
        ...asset,
        address,
        chainId,
        decimals: networkInfo ? networkInfo.decimals : asset.decimals,
        isNativeAsset: isNativeAsset(address, chainId),
        mainnetAddress: mainnetInfo ? mainnetInfo.address : chainId === ChainId.mainnet ? address : ('' as Address),
        uniqueId,
      });
    }
  } else {
    for (const asset of assets) {
      const mainnetInfo = getEvmAssetNetwork(asset.networks, ChainId.mainnet);
      const address = asset.address;
      const chainId = asset.chainId;
      const uniqueId = getUniqueId(address, chainId);

      results.push({
        ...asset,
        isNativeAsset: isNativeAsset(address, chainId),
        mainnetAddress: mainnetInfo ? mainnetInfo.address : chainId === ChainId.mainnet ? address : ('' as Address),
        uniqueId,
      });
    }
  }

  return results;
}

export function parseTokenSearchAcrossNetworks(assets: SearchAsset[]): SearchAsset[] {
  const results = assets.map(asset => {
    const assetNetworks = asset.networks;
    const networkKeys = Object.keys(assetNetworks);
    const firstNetworkChainId = Number(networkKeys.find(chainId => isEvmChainId(Number(chainId))) || asset.chainId);

    const mainnetInfo = getEvmAssetNetwork(assetNetworks, ChainId.mainnet);
    const firstNetworkInfo = getEvmAssetNetwork(assetNetworks, firstNetworkChainId);
    const chainId = mainnetInfo ? ChainId.mainnet : firstNetworkChainId;
    const address = mainnetInfo ? mainnetInfo.address : firstNetworkInfo?.address || asset.address;
    const decimals = mainnetInfo ? mainnetInfo.decimals : firstNetworkInfo?.decimals || asset.decimals;
    const uniqueId = getUniqueId(address, chainId);

    return {
      ...asset,
      address,
      chainId,
      decimals,
      isNativeAsset: isNativeAsset(address, chainId),
      mainnetAddress: mainnetInfo ? mainnetInfo.address : chainId === ChainId.mainnet ? address : ('' as Address),
      uniqueId,
    };
  });
  const uniqRes = uniqBy(results, 'address');
  return uniqRes;
}
