import { type BigNumberish } from '@ethersproject/bignumber';

import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { analytics } from '@/analytics';
import { type EventProperties } from '@/analytics/event';
import { ChainId } from '@/features/network/types/backendNetworks';
import { useSwapsStore } from '@/state/swaps/swapsStore';

type SwapEventTypes = typeof analytics.event.swapsSubmitted | typeof analytics.event.swapsFailed;

type SwapEventParameters<T extends SwapEventTypes> = {
  /** Defaults to the user's preference. */
  degenMode?: boolean;
  isHardwareWallet: boolean;
  parameters: {
    assetToBuy: Pick<SwapTokenListAsset, 'address' | 'chainId'>;
    assetToSell: Pick<SwapTokenListAsset, 'mainnetAddress'>;
    quote: { sellAmount: BigNumberish; buyAmount: BigNumberish; tradeAmountUSD: number | undefined };
  };
  type: 'crosschainSwap' | 'swap';
} & (T extends typeof analytics.event.swapsSubmitted
  ? {
      errorMessage?: undefined;
    }
  : {
      errorMessage: string;
    });

export function trackSwapEvent<T extends SwapEventTypes>(
  event: T,
  { degenMode = useSwapsStore.getState().degenMode, errorMessage, isHardwareWallet, parameters, type }: SwapEventParameters<T>
): void {
  const { inputAsset, outputAsset } = useSwapsStore.getState();
  const isBridge =
    !!inputAsset?.networks && !!inputAsset.chainId && inputAsset.networks[inputAsset.chainId]?.address === outputAsset?.address;

  const isSwappingToPopularAsset = outputAsset?.sectionId === 'popular';

  const {
    address: inputAssetAddress = '',
    chainId: inputAssetChainId = ChainId.mainnet,
    name: inputAssetName = '',
    symbol: inputAssetSymbol = '',
    type: inputAssetType = '',
  } = inputAsset || {};

  const {
    address: outputAssetAddress = '',
    chainId: outputAssetChainId = ChainId.mainnet,
    name: outputAssetName = '',
    symbol: outputAssetSymbol = '',
    type: outputAssetType = '',
  } = outputAsset || {};

  const params: EventProperties[T] = {
    degenMode,
    errorMessage: errorMessage ?? null,
    inputAssetAddress,
    inputAssetAmount: Number(parameters.quote.sellAmount),
    inputAssetChainId,
    inputAssetName,
    inputAssetSymbol,
    inputAssetType,
    isBridge,
    isHardwareWallet,
    isSwappingToPopularAsset,
    mainnetAddress:
      parameters.assetToBuy.chainId === ChainId.mainnet ? parameters.assetToBuy.address : parameters.assetToSell.mainnetAddress,
    outputAssetAddress,
    outputAssetAmount: Number(parameters.quote.buyAmount),
    outputAssetChainId,
    outputAssetName,
    outputAssetSymbol,
    outputAssetType,
    tradeAmountUSD: parameters.quote.tradeAmountUSD,
    type,
  };

  analytics.track(event, params);
}
