import { getAddress } from 'viem';

import { type SearchAsset } from '@/__swaps__/types/search';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type EvmSwapAsset } from '@/features/solana/core/swap';

export function toEvmSwapAsset(asset: SearchAsset): EvmSwapAsset {
  return {
    id: asset.uniqueId,
    chain: 'evm',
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
