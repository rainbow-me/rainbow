import { type AddressOrEth } from '@/__swaps__/types/assets';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type ChainId } from '@/features/network/types/backendNetworks';
import isLowerCaseMatch from '@/utils/isLowerCaseMatch';

export function isNativeAsset(address: AddressOrEth | string, chainId: ChainId) {
  const nativeAsset = useBackendNetworksStore.getState().getChainsNativeAsset()[chainId];
  if (!nativeAsset) return false;
  return isLowerCaseMatch(nativeAsset.address, address);
}
