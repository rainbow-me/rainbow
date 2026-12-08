import { address } from '@solana/addresses';
import { getAddress } from 'viem';

import { type SearchAsset } from '@/__swaps__/types/search';
import { getUniqueId } from '@/entities/assetId';
import { type RainbowToken } from '@/entities/tokens';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { type EvmSwapAsset, type SwapAsset } from '@/features/solana/core/swap';
import { ETH_ADDRESS } from '@/references/constants';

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

const NATIVE_SOL_ADDRESS = address('So11111111111111111111111111111111111111111');

export function toRainbowToken(token: SwapAsset): RainbowToken {
  const address =
    token.chain === 'solana'
      ? token.asset.kind === 'native'
        ? NATIVE_SOL_ADDRESS
        : token.asset.address
      : token.asset.kind === 'native'
        ? ETH_ADDRESS
        : token.asset.address;
  const chainId = token.chain === 'solana' ? SOLANA_CHAIN_ID : token.asset.chainId;
  return {
    address,
    chainId,
    uniqueId: getUniqueId(address, chainId),
    mainnetAddress: token.chain === 'evm' ? token.mainnetAddress : undefined,
    name: token.name,
    symbol: token.symbol,
    decimals: token.decimals,
    icon_url: token.iconUrl,
    isVerified: token.isVerified,
    isNativeAsset: token.asset.kind === 'native',
  };
}
