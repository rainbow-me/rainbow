import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { type SelectedSwapAsset } from '@/__swaps__/types/assets';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

export const useSwapOutputQuotesDisabled = ({
  inputAsset,
  outputAsset,
}: {
  inputAsset: SharedValue<SelectedSwapAsset | null>;
  outputAsset: SharedValue<SelectedSwapAsset | null>;
}): SharedValue<boolean> => {
  const swapSupportedChainIds = useBackendNetworksStore(state => state.getSwapExactOutputSupportedChainIds());
  const bridgeSupportedChainIds = useBackendNetworksStore(state => state.getBridgeExactOutputSupportedChainIds());

  const outputQuotesAreDisabled = useDerivedValue(() => {
    if (inputAsset.value?.chainId === SOLANA_CHAIN_ID || outputAsset.value?.chainId === SOLANA_CHAIN_ID) return true;
    if (!inputAsset.value || !outputAsset.value) return false;

    if (inputAsset.value.chainId === outputAsset.value.chainId) {
      return !swapSupportedChainIds.includes(inputAsset.value.chainId);
    } else {
      return !bridgeSupportedChainIds.includes(inputAsset.value.chainId);
    }
  });

  return outputQuotesAreDisabled;
};
