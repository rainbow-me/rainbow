import { useCallback, useEffect, useRef } from 'react';
import { InteractionManager } from 'react-native';

import { runOnJS } from 'react-native-reanimated';

import { type ExtendedAnimatedAssetWithColors } from '@/__swaps__/types/assets';
import { SwapAssetType } from '@/__swaps__/types/swap';
import { analytics } from '@/analytics';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { useSwapsStore } from '@/state/swaps/swapsStore';

import { type EvmSwapContextValue } from '../providers/evm-swap-provider';

export function useEvmFlipAssets({
  SwapInputController,
  internalSelectedInputAsset,
  internalSelectedOutputAsset,
  isQuoteStale,
  selectedOutputChainId,
  setAsset,
}: Pick<
  EvmSwapContextValue,
  | 'SwapInputController'
  | 'internalSelectedInputAsset'
  | 'internalSelectedOutputAsset'
  | 'isQuoteStale'
  | 'selectedOutputChainId'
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
      assetChainId: ChainId | undefined;
      assetToSet: ExtendedAnimatedAssetWithColors | null;
      assetTypeToSet: SwapAssetType;
      inputAmount: string | number;
      outputChainId: SupportedChainId;
    }) => {
      setAsset({ asset: assetToSet, type: assetTypeToSet });

      let shouldUpdateSelectedOutputChainId = false;
      let newInputChainId: ChainId | null = null;
      let previousInputAsset: { address: string; chainId: ChainId; symbol: string } | null = null;
      let previousOutputAsset: { address: string; chainId: ChainId; symbol: string } | null = null;

      useSwapsStore.setState(state => {
        const { outputAsset: newInputAsset, inputAsset: newOutputAsset } = state;

        if (newInputAsset) {
          shouldUpdateSelectedOutputChainId = state.selectedOutputChainId !== newInputAsset.chainId;
          newInputChainId = newInputAsset.chainId;
          previousOutputAsset = { address: newInputAsset.address, chainId: newInputAsset.chainId, symbol: newInputAsset.symbol };
        }
        if (newOutputAsset) {
          previousInputAsset = { address: newOutputAsset.address, chainId: newOutputAsset.chainId, symbol: newOutputAsset.symbol };
        }
        return {
          inputAsset: newInputAsset,
          outputAsset: newOutputAsset,
        };
      });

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
