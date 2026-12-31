import React from 'react';

import BigNumber from 'bignumber.js';
import { formatUnits } from 'viem';

import { Box, Inline, Text } from '@/design-system';
import { getUniqueId } from '@/entities/assetId';
import { convertAmountToNativeDisplayWorklet } from '@/features/currency/utils/nativeDisplay';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSharedValueState } from '@/hooks/reanimated/useSharedValueState';
import * as i18n from '@/languages';
import { useAssetBalance } from '@/resources/assets/assetBalance';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { swapsStore } from '@/state/swaps/swapsStore';

import { useSwapContext } from '../providers/swap-context';
import { GasFeeRow, SelectedGasView } from './GasButton';

export function SdkSwapGasFee({ review = false }: { review?: boolean }) {
  const {
    sdk: { trade },
    isFetching,
    isQuoteStale,
  } = useSwapContext();
  const buyTokenColor = swapsStore(s => s.outputAsset?.highContrastColor);
  const fetching = useSharedValueState(isFetching);
  const stale = useSharedValueState(isQuoteStale);
  const currency = userAssetsStoreManager(state => state.currency);
  const chainId = trade?.inputAsset.chainId ?? SOLANA_CHAIN_ID;
  const nativeAsset = useBackendNetworksStore(state => state.getChainsNativeAsset()[chainId]);
  const nativeBalance = useAssetBalance(nativeAsset ? { uniqueId: getUniqueId(nativeAsset.address, chainId) } : null);
  const nativePrice = new BigNumber(nativeBalance?.nativePrice ?? 0);
  // Gas is free whenever the user doesn't pay it separately, even if the provider takes it out of the quote.
  const sponsored = !!trade && !fetching && !stale && trade.prepared.review.gasless;
  const getNetworkFee = () => {
    if (!trade || fetching || stale) return '--';
    if (sponsored) return convertAmountToNativeDisplayWorklet('0', currency);
    if (!nativeAsset) return '--';
    const fee = formatUnits(trade.networkFee, nativeAsset.decimals);
    return nativePrice.gt(0)
      ? convertAmountToNativeDisplayWorklet(nativePrice.times(fee).toFixed(), currency, true)
      : `${new BigNumber(fee).precision(3).toFixed()} ${nativeAsset.symbol}`;
  };
  const networkFee = getNetworkFee();
  if (review)
    return (
      <Inline alignVertical="center" alignHorizontal="justify" wrap={false}>
        <Text color="labelTertiary" size="15pt" weight="semibold">
          {i18n.t(i18n.l.gas.network_fee)}
        </Text>
        <Text color="label" size="15pt" weight="bold" tabularNumbers testID="swap-sdk-network-fee">
          {networkFee}
        </Text>
      </Inline>
    );
  return (
    <Box gap={12}>
      {sponsored ? (
        <SelectedGasView sponsored buyTokenColor={buyTokenColor} />
      ) : (
        <Text color="label" size="15pt" weight="heavy">
          {i18n.t(i18n.l.swap.gas.network_fee)}
        </Text>
      )}
      <GasFeeRow sponsored={sponsored}>
        <Text
          color={sponsored ? 'labelQuinary' : 'labelTertiary'}
          size="15pt"
          weight="bold"
          tabularNumbers
          style={{ letterSpacing: 0.3, textDecorationLine: sponsored ? 'line-through' : undefined }}
        >
          {/* shortcut: the SDK exposes provider totals, not pre-sponsorship network gas; show a placeholder until it does. */}
          {sponsored ? '--' : networkFee}
        </Text>
      </GasFeeRow>
    </Box>
  );
}
