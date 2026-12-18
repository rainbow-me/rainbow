import { useCallback, useEffect, useRef } from 'react';
import { InteractionManager } from 'react-native';

import { runOnJS } from 'react-native-reanimated';

import { type SelectedSwapAsset } from '@/__swaps__/types/assets';
import { SwapAssetType } from '@/__swaps__/types/swap';
import { analytics } from '@/analytics';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { useSwapsStore } from '@/state/swaps/swapsStore';

import { type SwapContextValue } from '../providers/swap-provider';
import { NavigationSteps } from './useSwapNavigation';

export function useFlipAssets({
  SwapInputController,
  internalSelectedInputAsset,
  internalSelectedOutputAsset,
  isQuoteStale,
  selectedOutputChainId,
  isSwapping,
  configProgress,
  setAsset,
}: Pick<
  SwapContextValue,
  | 'SwapInputController'
  | 'internalSelectedInputAsset'
  | 'internalSelectedOutputAsset'
  | 'isQuoteStale'
  | 'selectedOutputChainId'
  | 'isSwapping'
  | 'configProgress'
  | 'setAsset'
>) {
  const chainSetTimeoutId = useRef<NodeJS.Timeout | null>(null);

  const flipWithTracking = useCallback(
    ({
      assetChainId,
      assetToSet,
      assetTypeToSet,
      inputAmount,
      outputChainId,
    }: {
      assetChainId: SupportedChainId | undefined;
      assetToSet: SelectedSwapAsset | null;
      assetTypeToSet: SwapAssetType;
      inputAmount: string | number;
      outputChainId: SupportedChainId;
    }) => {
      const { inputAsset, outputAsset } = useSwapsStore.getState();
      const previousInputAsset = inputAsset && { address: inputAsset.address, chainId: inputAsset.chainId, symbol: inputAsset.symbol };
      const previousOutputAsset = outputAsset && { address: outputAsset.address, chainId: outputAsset.chainId, symbol: outputAsset.symbol };
      const newInputChainId = outputAsset?.chainId ?? null;
      const shouldUpdateSelectedOutputChainId =
        newInputChainId !== null && useSwapsStore.getState().selectedOutputChainId !== newInputChainId;
      setAsset({ asset: assetToSet, type: assetTypeToSet });

      const shouldUpdateAnimatedSelectedOutputChainId = outputChainId !== assetChainId;

      if (newInputChainId !== null && (shouldUpdateSelectedOutputChainId || shouldUpdateAnimatedSelectedOutputChainId)) {
        if (chainSetTimeoutId.current) {
          clearTimeout(chainSetTimeoutId.current);
        }

        // This causes a heavy re-render in the output token list, so we delay updating the selected output chain until
        // the animation is most likely complete.
        chainSetTimeoutId.current = setTimeout(() => {
          InteractionManager.runAfterInteractions(() => {
            if (shouldUpdateSelectedOutputChainId) {
              useSwapsStore.setState(state => ({
                selectedOutputChainId: state.inputAsset?.chainId ?? ChainId.mainnet,
              }));
            }
            if (shouldUpdateAnimatedSelectedOutputChainId) {
              selectedOutputChainId.value = newInputChainId ?? ChainId.mainnet;
            }
          });
        }, 750);
      }

      analytics.track(analytics.event.swapsFlippedAssets, { inputAmount, previousInputAsset, previousOutputAsset });
    },
    [selectedOutputChainId, setAsset]
  );

  const handleFlipAssets = useCallback(() => {
    'worklet';
    if (isSwapping.value || configProgress.value === NavigationSteps.SHOW_REVIEW) return;
    if (internalSelectedInputAsset.value || internalSelectedOutputAsset.value) {
      isQuoteStale.value = 1;
      const assetTypeToSet = internalSelectedInputAsset.value ? SwapAssetType.outputAsset : SwapAssetType.inputAsset;
      const assetToSet = assetTypeToSet === SwapAssetType.inputAsset ? internalSelectedOutputAsset.value : internalSelectedInputAsset.value;

      runOnJS(flipWithTracking)({
        assetChainId: assetToSet?.chainId,
        assetToSet,
        assetTypeToSet,
        inputAmount: SwapInputController.inputValues.value.inputAmount,
        outputChainId: selectedOutputChainId.value,
      });
    }
  }, [
    isSwapping,
    configProgress,
    SwapInputController.inputValues,
    flipWithTracking,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    isQuoteStale,
    selectedOutputChainId,
  ]);

  useEffect(() => {
    return () => {
      if (chainSetTimeoutId.current) {
        clearTimeout(chainSetTimeoutId.current);
      }
    };
  }, []);

  return handleFlipAssets;
}
