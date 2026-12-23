import React from 'react';

import BigNumber from 'bignumber.js';
import { formatUnits } from 'viem';

import { Box, Inline, Text } from '@/design-system';
import { getUniqueId } from '@/entities/assetId';
import { convertAmountToNativeDisplayWorklet } from '@/features/currency/utils/nativeDisplay';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSharedValueState } from '@/hooks/reanimated/useSharedValueState';
import * as i18n from '@/languages';
import { useAssetBalance } from '@/resources/assets/assetBalance';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';

import { useSwapContext } from '../providers/swap-context';
import { GasFeeRow, SelectedGasView } from './GasButton';

export function SdkSwapGasFee({ review = false }: { review?: boolean }) {
  const {
    sdk: { trade },
    isFetching,
    isQuoteStale,
    internalSelectedOutputAsset,
  } = useSwapContext();
  const fetching = useSharedValueState(isFetching);
  const stale = useSharedValueState(isQuoteStale);
  const currency = userAssetsStoreManager(state => state.currency);
  const solBalance = useAssetBalance({ uniqueId: getUniqueId(NATIVE_SOL_ADDRESS, SOLANA_CHAIN_ID) });
  const solPrice = new BigNumber(solBalance?.nativePrice ?? 0);
  const sponsored = !!trade && !fetching && !stale && trade.prepared.review.gasless && trade.prepared.review.sponsorship === 'full';
  const networkFee =
    !trade || fetching || stale
      ? '--'
      : trade.networkFeeLamports === 0n
        ? convertAmountToNativeDisplayWorklet('0', currency)
        : solPrice.gt(0)
          ? convertAmountToNativeDisplayWorklet(solPrice.times(formatUnits(trade.networkFeeLamports, 9)).toFixed(), currency, true)
          : `${formatUnits(trade.networkFeeLamports, 9)} SOL`;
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
        <SelectedGasView sponsored buyTokenColor={internalSelectedOutputAsset.value?.highContrastColor} />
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
