import BigNumber from 'bignumber.js';
import { formatUnits } from 'viem';

import { useSwapContext } from '@/__swaps__/screens/Swap/providers/swap-context';
import { getUniqueId } from '@/entities/assetId';
import { convertAmountToNativeDisplayWorklet } from '@/features/currency/utils/nativeDisplay';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import * as i18n from '@/languages';
import { useAssetBalance } from '@/resources/assets/assetBalance';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useSwapsStore } from '@/state/swaps/swapsStore';

/** The network fee in the quote for a swap to or from Solana. The quote sets the gas price, so there is no gas speed to choose. */
export function useSdkSwapNetworkFee(): { networkFee: string; sponsored: boolean; willDelegate: boolean } {
  const {
    sdk: { trade: latestTrade },
  } = useSwapContext();
  const inputAssetId = useSwapsStore(state => state.inputAsset?.uniqueId);
  // Keep the last fee while the quote refreshes, like EVM swaps do, but not after the user picks another token to sell.
  const trade = latestTrade?.inputAsset.uniqueId === inputAssetId ? latestTrade : null;
  const chainId = trade?.inputAsset.chainId;
  const currency = userAssetsStoreManager(state => state.currency);
  const nativeAsset = useBackendNetworksStore(state => (chainId ? state.getChainsNativeAsset()[chainId] : undefined));
  const nativeBalance = useAssetBalance(nativeAsset && chainId ? { uniqueId: getUniqueId(nativeAsset.address, chainId) } : null);

  // Gas is free whenever the user doesn't pay it separately, even if the provider takes it out of the quote.
  const sponsored = !!trade?.prepared.review.gasless;
  const willDelegate = trade?.sourceChain === 'evm' && trade.willDelegate;
  if (sponsored) return { networkFee: i18n.t(i18n.l.swap.gas.gas_sponsored), sponsored, willDelegate };
  if (!trade || !nativeAsset) return { networkFee: '--', sponsored, willDelegate };

  const fee = formatUnits(trade.estimatedNetworkFee, nativeAsset.decimals);
  const nativePrice = new BigNumber(nativeBalance?.nativePrice ?? 0);
  const networkFee = nativePrice.gt(0)
    ? convertAmountToNativeDisplayWorklet(nativePrice.times(fee).toFixed(), currency, true)
    : `${new BigNumber(fee).precision(3).toFixed()} ${nativeAsset.symbol}`;
  return { networkFee, sponsored, willDelegate };
}
