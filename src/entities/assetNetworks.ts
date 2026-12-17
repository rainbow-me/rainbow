import { type AssetAddress } from '@/__swaps__/types/assets';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { isEvmChainId, type SupportedChainId } from '@/features/network/types/supportedChainId';

export type AssetNetwork<C extends SupportedChainId = SupportedChainId> = {
  address: AssetAddress<C>;
  decimals: number;
};

export type AssetNetworks = Partial<Record<SupportedChainId, AssetNetwork>>;

// Backend deployment addresses belong to their chain-ID key; no address revalidation is needed here.
function isEvmAssetNetwork(chainId: SupportedChainId, network: AssetNetwork | undefined): network is AssetNetwork<ChainId> {
  return network !== undefined && isEvmChainId(chainId);
}

export function getEvmAssetNetwork(networks: AssetNetworks | undefined, chainId: SupportedChainId): AssetNetwork<ChainId> | undefined {
  const network = networks?.[chainId];
  return isEvmAssetNetwork(chainId, network) ? network : undefined;
}
