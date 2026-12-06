import { getAddress } from 'viem';

import { type SearchAsset } from '@/__swaps__/types/search';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type EvmSwapAsset } from '@/features/solana/core/swap';

export function toEvmSwapAsset(
  asset: Pick<SearchAsset, 'address' | 'chainId' | 'uniqueId' | 'name' | 'symbol' | 'decimals' | 'icon_url' | 'isNativeAsset'> &
    Partial<Pick<SearchAsset, 'isVerified' | 'mainnetAddress'>>
): EvmSwapAsset {
  return {
    id: asset.uniqueId,
    chain: 'evm',
    mainnetAddress: asset.mainnetAddress,
    name: asset.name,
    symbol: asset.symbol,
    network: useBackendNetworksStore.getState().getChainsLabel()[asset.chainId],
    decimals: asset.decimals,
    iconUrl: asset.icon_url,
    isVerified: asset.isVerified,
    asset: asset.isNativeAsset
      ? { location: 'evm', kind: 'native', chainId: asset.chainId }
      : { location: 'evm', kind: 'erc20', chainId: asset.chainId, address: getAddress(asset.address) },
  };
}
