import React from 'react';

import BigNumber from 'bignumber.js';
import { ScrollView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';
import { formatUnits } from 'viem';

import { GasFeeRow, SelectedGasView } from '@/__swaps__/screens/Swap/components/GasButton';
import { SwapActionButton } from '@/__swaps__/screens/Swap/components/SwapActionButton';
import { SwapActionRow, SwapBottomPanelFrame } from '@/__swaps__/screens/Swap/components/SwapBottomPanelFrame';
import { SwapWarningView } from '@/__swaps__/screens/Swap/components/SwapWarning';
import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { useHoldToActivate } from '@/components/buttons/useHoldToActivate';
import { Box, Text, useForegroundColor } from '@/design-system';
import { getUniqueId } from '@/entities/assetId';
import { convertAmountToNativeDisplayWorklet } from '@/features/currency/utils/nativeDisplay';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import * as i18n from '@/languages';
import { useAssetBalance } from '@/resources/assets/assetBalance';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';

import { useSolanaSwapContext } from './SolanaSwapProvider';

const NO_QUOTE_LABEL = `􀇿 ${i18n.t(i18n.l.exchange.quote_errors.no_quote_available)}`;

export function SolanaSwapQuoteDetails() {
  const { amount, inputHolding, error, preparing, AnimatedSwapStyles } = useSolanaSwapContext();
  const warningColor = useForegroundColor('labelTertiary');
  const warningTitle = useDerivedValue(() => NO_QUOTE_LABEL);
  const warningSubtitle = useDerivedValue(() => '');
  const insufficientFunds = inputHolding !== undefined && new BigNumber(amount).gt(inputHolding.balance.amount);
  return (
    <Box
      as={Animated.View}
      padding="20px"
      width="full"
      style={[AnimatedSwapStyles.hideWhenInputsExpanded, AnimatedSwapStyles.hideWhileReviewingOrConfiguringGas]}
    >
      {error && !insufficientFunds && !preparing && (
        <SwapWarningView
          title={warningTitle}
          subtitle={warningSubtitle}
          titleStyle={{ color: warningColor, textAlign: 'center' }}
          subtitleStyle={{ opacity: 0 }}
          style={{ alignItems: 'center' }}
        />
      )}
    </Box>
  );
}

export function SolanaSwapBottomPanel() {
  const currency = userAssetsStoreManager(state => state.currency);
  const {
    input,
    amount,
    inputHolding,
    trade,
    preparing,
    submitting,
    reviewing,
    error,
    locked,
    startReview,
    submit,
    edit,
    internalSelectedOutputAsset: buttonAsset,
  } = useSolanaSwapContext();
  const inputNetwork = trade ? useBackendNetworksStore.getState().getChainsLabel()[trade.inputAsset.chainId] : undefined;
  const inputIsZero = new BigNumber(amount).isZero();
  const insufficientFunds = !!input && inputHolding !== undefined && new BigNumber(amount).gt(inputHolding.balance.amount);
  const hold = useHoldToActivate({ duration: 400, onActivate: submit, disabled: !reviewing || !trade || locked });
  const actionIcon = useDerivedValue<string>(() =>
    submitting || preparing || inputIsZero || insufficientFunds ? '' : reviewing ? '􀎽' : '􀕹'
  );
  const actionIconStyle = useAnimatedStyle(() => ({ display: actionIcon.value ? 'flex' : 'none' }));
  const hasTrade = !!trade;
  const actionDisabled = useDerivedValue<boolean | undefined>(() =>
    reviewing ? !hasTrade || locked : preparing || locked || !hasTrade || !!error
  );
  const solBalance = useAssetBalance({ uniqueId: getUniqueId(NATIVE_SOL_ADDRESS, SOLANA_CHAIN_ID) });
  const solPrice = new BigNumber(solBalance?.nativePrice ?? 0);
  const isNetworkFeeSponsored = !!trade && !preparing && trade.prepared.review.gasless && trade.prepared.review.sponsorship === 'full';
  const networkFee =
    !trade || preparing || error
      ? '--'
      : trade.networkFeeLamports === 0n
        ? convertAmountToNativeDisplayWorklet('0', currency)
        : solPrice.gt(0)
          ? convertAmountToNativeDisplayWorklet(solPrice.times(formatUnits(trade.networkFeeLamports, 9)).toFixed(), currency, true)
          : `${formatUnits(trade.networkFeeLamports, 9)} SOL`;

  return (
    <SwapBottomPanelFrame>
      {reviewing && (
        <ScrollView
          disallowInterruption
          style={{ flex: 1, marginBottom: 24 }}
          contentContainerStyle={{ gap: 16 }}
          keyboardShouldPersistTaps="handled"
        >
          {trade && (
            <Box gap={12} testID="solana-swap-review">
              <Text color="label" size="17pt" weight="bold">
                Review swap
              </Text>
              <Text color="labelSecondary" size="15pt" weight="medium">
                Spend: {formatUnits(trade.input, trade.inputAsset.decimals)} {trade.inputAsset.symbol} on {inputNetwork}
              </Text>
              <Text color="labelSecondary" size="15pt" weight="medium">
                Receive: {formatUnits(trade.prepared.review.output.amount, trade.outputAsset.decimals)} {trade.outputAsset.symbol}
              </Text>
              <Text color="labelSecondary" size="15pt" weight="medium">
                Minimum received: {formatUnits(trade.prepared.review.output.minimumAmount ?? 0n, trade.outputAsset.decimals)}{' '}
                {trade.outputAsset.symbol}
              </Text>
              <Text color="labelSecondary" size="13pt" weight="medium">
                Recipient: {isEvmChainId(trade.outputAsset.chainId) ? trade.account.sourceEvmAddress : trade.account.address}
              </Text>
              <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                <Text color="labelTertiary" size="15pt" weight="semibold">
                  {i18n.t(i18n.l.gas.network_fee)}
                </Text>
                <Text color="label" size="15pt" weight="bold" tabularNumbers testID="solana-swap-network-fee">
                  {networkFee}
                </Text>
              </Box>
              <Text color="labelSecondary" size="13pt" weight="medium">
                {input && isEvmChainId(input.chainId)
                  ? 'Gas and provider fees sponsored. This route may authorize Rainbow EVM delegation.'
                  : 'Provider fees are sponsored.'}
              </Text>
            </Box>
          )}
          {!locked && (
            <ButtonPressAnimation
              onPress={() => {
                edit();
              }}
            >
              <Text align="center" color="blue" size="15pt" weight="semibold">
                Edit amount
              </Text>
            </ButtonPressAnimation>
          )}
        </ScrollView>
      )}
      <SwapActionRow
        fee={
          <Box gap={12}>
            {isNetworkFeeSponsored ? (
              <SelectedGasView sponsored buyTokenColor={buttonAsset.value?.highContrastColor} />
            ) : (
              <Text color="label" size="15pt" weight="heavy">
                {i18n.t(i18n.l.swap.gas.network_fee)}
              </Text>
            )}
            <GasFeeRow sponsored={isNetworkFeeSponsored}>
              <Text
                color={isNetworkFeeSponsored ? 'labelQuinary' : 'labelTertiary'}
                size="15pt"
                weight="bold"
                tabularNumbers
                style={{ letterSpacing: 0.3, textDecorationLine: isNetworkFeeSponsored ? 'line-through' : undefined }}
              >
                {/* shortcut: the SDK exposes provider totals, not pre-sponsorship network gas; show a placeholder until it does. */}
                {isNetworkFeeSponsored ? '--' : networkFee}
              </Text>
            </GasFeeRow>
          </Box>
        }
      >
        <Box style={{ flex: 1 }}>
          <SwapActionButton
            asset={buttonAsset}
            icon={actionIcon}
            iconStyle={actionIconStyle}
            disabled={actionDisabled}
            holdProgress={reviewing ? hold.holdProgress : undefined}
            longPressDuration={hold.gestureHandlerProps.longPressDuration}
            onPressStartWorklet={reviewing ? hold.gestureHandlerProps.onPressStartWorklet : undefined}
            onLongPressWorklet={reviewing ? hold.gestureHandlerProps.onLongPressWorklet : undefined}
            onLongPressEndWorklet={reviewing ? hold.gestureHandlerProps.onLongPressEndWorklet : undefined}
            onLongPressJS={reviewing ? hold.gestureHandlerProps.onLongPressJS : undefined}
            onPressJS={reviewing ? undefined : startReview}
            testID={reviewing ? 'solana-swap-confirm' : 'solana-swap-review-button'}
            label={
              reviewing
                ? submitting
                  ? i18n.t(i18n.l.swap.actions.swapping)
                  : i18n.t(i18n.l.swap.actions.hold_to_swap)
                : inputIsZero
                  ? i18n.t(i18n.l.swap.actions.enter_amount)
                  : insufficientFunds
                    ? i18n.t(i18n.l.swap.actions.insufficient_funds)
                    : preparing
                      ? i18n.t(i18n.l.swap.actions.fetching_prices)
                      : i18n.t(i18n.l.swap.actions.review)
            }
            scaleTo={0.9}
          />
        </Box>
      </SwapActionRow>
    </SwapBottomPanelFrame>
  );
}
