import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { extractColorValueForColors } from '@/__swaps__/utils/swaps';
import { isEvmChainId } from '@/features/network/types/supportedChainId';

export function getSwapAssetColors(token: SwapTokenListAsset | null) {
  const isEth = token && isEvmChainId(token.chainId) && token.isNativeAsset && token.symbol === 'ETH';
  return {
    ...extractColorValueForColors({ colors: isEth ? {} : (token?.colors ?? {}) }),
    symbol: token?.symbol ?? '',
  };
}
