import { ChainId } from '@/features/network/types/backendNetworks';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useSwapsStore } from '@/state/swaps/swapsStore';

export function explainDisabledSwapOutput() {
  const { inputAsset, outputAsset } = useSwapsStore.getState();
  const inputTokenSymbol = inputAsset?.symbol;
  const outputTokenSymbol = outputAsset?.symbol;
  const isCrosschainSwap = inputAsset?.chainId !== outputAsset?.chainId;
  const isBridgeSwap = inputTokenSymbol === outputTokenSymbol;

  Navigation.handleAction(Routes.EXPLAIN_SHEET, {
    inputToken: inputTokenSymbol,
    fromChainId: inputAsset?.chainId ?? ChainId.mainnet,
    toChainId: outputAsset?.chainId ?? ChainId.mainnet,
    isCrosschainSwap,
    isBridgeSwap,
    outputToken: outputTokenSymbol,
    type: 'output_disabled',
  });
}
