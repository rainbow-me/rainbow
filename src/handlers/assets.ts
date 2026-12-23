import { type AddressOrEth } from '@/__swaps__/types/assets';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import isLowerCaseMatch from '@/utils/isLowerCaseMatch';

export function isNativeAsset(address: AddressOrEth | string, chainId: SupportedChainId) {
  const nativeAsset = useBackendNetworksStore.getState().getChainsNativeAsset()[chainId];
  if (!nativeAsset) return false;
  return chainId === SOLANA_CHAIN_ID ? nativeAsset.address === address : isLowerCaseMatch(nativeAsset.address, address);
}
