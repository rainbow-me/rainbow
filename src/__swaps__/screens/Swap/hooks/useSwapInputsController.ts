import { type ExtendedAnimatedAssetWithColors } from '@/__swaps__/types/assets';
import { buildQuoteParams, getQuotePrice } from '@/__swaps__/utils/swaps';
import { analytics } from '@/analytics';
import { convertRawAmountToDecimalFormat } from '@/helpers/utilities';
import { logger } from '@/logger';
import { swapsStore } from '@/state/swaps/swapsStore';
import { getAccountAddress } from '@/state/wallets/walletsStore';
import { getCrosschainQuote, getQuote, type CrosschainQuote, type Quote } from '@rainbow-me/swaps';

import { analyticsTrackQuoteFailed } from './analyticsTrackQuoteFailed';
import { useSwapInputState, type SwapQuoteAdapter } from './useSwapInputState';

export const evmQuoteAdapter: SwapQuoteAdapter<ExtendedAnimatedAssetWithColors, Quote | CrosschainQuote> = {
  async request({ inputAsset, outputAsset, inputAmount, outputAmount, lastTypedInput }) {
    const currentAddress = getAccountAddress();
    const { slippage, source } = swapsStore.getState();
    const params = buildQuoteParams({
      currentAddress,
      inputAmount,
      inputAsset: inputAsset.value,
      outputAmount,
      outputAsset: outputAsset.value,
      lastTypedInput,
      slippage,
      source,
    });
    const isCrosschainSwap = inputAsset.value?.chainId !== outputAsset.value?.chainId;
    logger.debug(`[useSwapInputsController]: quote params`, { data: params });
    if (!params) return null;
    const data = await (isCrosschainSwap ? getCrosschainQuote(params) : getQuote(params));
    if (!data || 'error' in data) return { data };
    const input = inputAsset.value;
    const output = outputAsset.value;
    return {
      data,
      inputAmount:
        lastTypedInput === 'outputAmount' || lastTypedInput === 'outputNativeValue'
          ? Number(
              convertRawAmountToDecimalFormat(data.sellAmount.toString(), input?.networks[input.chainId]?.decimals ?? input?.decimals ?? 18)
            )
          : undefined,
      outputAmount:
        lastTypedInput === 'inputAmount' || lastTypedInput === 'inputNativeValue'
          ? Number(
              convertRawAmountToDecimalFormat(
                data.buyAmountMinusFees.toString(),
                output?.networks[output.chainId]?.decimals ?? output?.decimals ?? 18
              )
            )
          : undefined,
      inputPrice: data.sellTokenAsset?.price?.value,
      outputPrice: data.buyTokenAsset?.price?.value,
    };
  },
  getPrice: getQuotePrice,
  onApplied: data => swapsStore.setState({ quote: data }),
  onReceived: (quote, inputAsset, outputAsset) => analytics.track(analytics.event.swapsReceivedQuote, { inputAsset, outputAsset, quote }),
  onError: (data, context) => {
    'worklet';
    if (!data || 'error' in data)
      analyticsTrackQuoteFailed(data, {
        ...context,
        inputAmount: context.inputAmount === undefined ? undefined : Number(context.inputAmount),
        outputAmount: context.outputAmount === undefined ? undefined : Number(context.outputAmount),
      });
  },
};

export function useSwapInputsController(
  params: Omit<Parameters<typeof useSwapInputState<ExtendedAnimatedAssetWithColors, Quote | CrosschainQuote>>[0], 'quoteAdapter'>
) {
  return useSwapInputState({ ...params, quoteAdapter: evmQuoteAdapter });
}
