import { type SupportedAssetAddress } from '@/__swaps__/types/assets';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';

/**
 * @desc Get the address and chainId from a unique ID
 * @param uniqueId - The unique ID to get the address & (chainId || network) from
 * @returns The asset address and supported chain ID
 */
export const getAddressAndChainIdFromUniqueId = (uniqueId: string): { address: SupportedAssetAddress; chainId: SupportedChainId } => {
  const parts = uniqueId.split('_');

  // If the unique ID does not contain '_', it's a mainnet address
  if (parts.length === 1) {
    return { address: parts[0] as SupportedAssetAddress, chainId: ChainId.mainnet };
  }

  const address = parts[0] as SupportedAssetAddress;
  const networkOrChainId = parts[1];
  // if the second part is a string, it's probably a network
  if (isNaN(Number(networkOrChainId))) {
    const chainId = useBackendNetworksStore.getState().getChainsIdByName()[networkOrChainId] || ChainId.mainnet; // Default to mainnet if unknown
    return { address, chainId };
  }

  return { address, chainId: +networkOrChainId };
};
