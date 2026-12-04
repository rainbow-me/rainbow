import React from 'react';
import { ScrollView } from 'react-native';

import BigNumber from 'bignumber.js';
import { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';
import { formatUnits } from 'viem';

import { GasButtonView, GasFeeRow, SelectedGasView } from '@/__swaps__/screens/Swap/components/GasButton';
import { SwapActionButton } from '@/__swaps__/screens/Swap/components/SwapActionButton';
import { SwapNavbarView } from '@/__swaps__/screens/Swap/components/SwapNavbar';
import { SwapWarningView } from '@/__swaps__/screens/Swap/components/SwapWarning';
import { BOTTOM_ACTION_BAR_HEIGHT, CUSTOM_KEYBOARD_HEIGHT } from '@/__swaps__/screens/Swap/constants';
import { AnimatedSpinner } from '@/components/animations/AnimatedSpinner';
import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { useHoldToActivate } from '@/components/buttons/useHoldToActivate';
import { Page } from '@/components/layout';
import { navbarHeight } from '@/components/navbar/Navbar';
import { Box, Separator, Text, useColorMode, useForegroundColor } from '@/design-system';
import { getUniqueId } from '@/entities/assetId';
import { convertAmountToNativeDisplay, convertAmountToNativeDisplayWorklet } from '@/features/currency/utils/nativeDisplay';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { type SwapAsset } from '@/features/solana/core/swap';
import { useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { type SolanaSwapSelection } from '@/features/solana/data/swapSelection';
import { appearance, SolanaSwapAmountControls, SolanaSwapCard } from '@/features/solana/ui/SolanaSwapControls';
import { SolanaSwapTokenPicker } from '@/features/solana/ui/SolanaSwapTokenPicker';
import { handleSignificantDecimals } from '@/helpers/utilities';
import * as i18n from '@/languages';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { LIGHT_SEPARATOR_COLOR, SEPARATOR_COLOR } from '@/styles/constants';
import safeAreaInsetValues from '@/utils/safeAreaInsetValues';

import { useSolanaSwapController } from './useSolanaSwapController';

const NO_QUOTE_LABEL = `􀇿 ${i18n.t(i18n.l.exchange.quote_errors.no_quote_available)}`;

export function SolanaSwapFlow({ selection, onBack }: { selection: SolanaSwapSelection; onBack: () => void }) {
  const currency = userAssetsStoreManager(state => state.currency);
  const controller = useSolanaSwapController(selection, currency);
  const {
    input,
    output,
    amount,
    outputAmount,
    picker,
    balances,
    trade,
    preparing,
    submitting,
    reviewing,
    error,
    locked,
    changeAmount,
    setPicker,
    choose,
    startReview,
    submit,
    edit,
    inputEvmPrice,
    outputEvmPrice,
  } = controller;
  const title = useDerivedValue(() => 'Swap');
  const { data: solanaBalances } = useSolanaWalletBalances();
  const nativeValue = (id: SwapAsset | null, value: string) => {
    let price = new BigNumber(0);
    if (id?.chain === 'evm') price = new BigNumber((id === input ? inputEvmPrice : outputEvmPrice) ?? 0);
    else if (id) {
      const item = solanaBalances?.balances.get(
        getUniqueId(id.asset.kind === 'token' ? id.asset.address : 'So11111111111111111111111111111111111111111', SOLANA_CHAIN_ID)
      );
      if (item?.value && new BigNumber(item.amount).gt(0)) price = new BigNumber(item.value).div(item.amount);
    }
    return convertAmountToNativeDisplay(price.times(value || '0').toFixed(), currency);
  };
  const { isDarkMode } = useColorMode();
  const buttonAsset = useDerivedValue(() => appearance(output));
  const blue = useForegroundColor('blue');
  const warningColor = useForegroundColor('labelTertiary');
  const warningTitle = useDerivedValue(() => NO_QUOTE_LABEL);
  const warningSubtitle = useDerivedValue(() => '');

  const inputIsZero = new BigNumber(amount).isZero();
  const inputBalance = input ? balances[input.id] : undefined;
  const outputBalance = output ? balances[output.id] : undefined;
  const insufficientFunds = !!input && inputBalance !== undefined && new BigNumber(amount).gt(formatUnits(inputBalance, input.decimals));
  const hold = useHoldToActivate({ duration: 400, onActivate: submit, disabled: !reviewing || !trade || locked });
  const actionIcon = useDerivedValue<string>(() =>
    submitting || preparing || inputIsZero || insufficientFunds ? '' : reviewing ? '􀎽' : '􀕹'
  );
  const actionIconStyle = useAnimatedStyle(() => ({ display: actionIcon.value ? 'flex' : 'none' }));
  const hasTrade = !!trade;
  const actionDisabled = useDerivedValue<boolean | undefined>(() =>
    reviewing ? !hasTrade || locked : preparing || locked || !hasTrade || !!error
  );
  const solBalance = solanaBalances?.balances.get(getUniqueId('So11111111111111111111111111111111111111111', SOLANA_CHAIN_ID));
  const solPrice =
    solanaBalances?.address === selection.address &&
    solanaBalances.currency.toUpperCase() === currency &&
    solBalance?.value &&
    new BigNumber(solBalance.amount).gt(0)
      ? new BigNumber(solBalance.value).div(solBalance.amount)
      : new BigNumber(0);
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
    <Box as={Page} height="full" testID="solana-swap-flow">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          alignItems: 'center',
          paddingTop: safeAreaInsetValues.top + (navbarHeight - 12) + 29,
          paddingBottom:
            !reviewing && !locked && input && !picker
              ? CUSTOM_KEYBOARD_HEIGHT + BOTTOM_ACTION_BAR_HEIGHT + 100
              : BOTTOM_ACTION_BAR_HEIGHT + 24,
        }}
      >
        {picker ? (
          <Box width="full">
            <Box paddingHorizontal="20px" paddingBottom="16px">
              <Text color="label" size="20pt" weight="bold">
                {picker === 'input' ? 'Token to Swap' : 'Token to Get'}
              </Text>
            </Box>
            <SolanaSwapTokenPicker
              output={picker === 'output'}
              selected={picker === 'input' ? input : output}
              balances={balances}
              onSelect={choose}
              onCancel={() => setPicker(null)}
            />
            <Box padding="20px" gap={20}>
              <ButtonPressAnimation onPress={onBack}>
                <Text color="blue" size="17pt" weight="semibold">
                  Other networks
                </Text>
              </ButtonPressAnimation>
              <ButtonPressAnimation onPress={() => setPicker(null)}>
                <Text color="blue" size="17pt" weight="semibold">
                  Cancel
                </Text>
              </ButtonPressAnimation>
            </Box>
          </Box>
        ) : (
          <>
            <SolanaSwapCard
              token={input}
              nativeValue={nativeValue(input, amount)}
              amount={amount}
              balance={
                input && inputBalance !== undefined
                  ? `${handleSignificantDecimals(formatUnits(inputBalance, input.decimals), input.decimals)} ${input.symbol}`
                  : 'Loading balance…'
              }
              onSelect={() => {
                if (!locked) {
                  setPicker('input');
                }
              }}
              onMax={
                input && inputBalance !== undefined && !locked ? () => changeAmount(formatUnits(inputBalance, input.decimals)) : undefined
              }
            />
            <Box height={{ custom: 12 }} width={{ custom: 28 }} style={{ zIndex: 1 }} justifyContent="center" alignItems="center">
              <Box
                background="fillSecondary"
                borderRadius={15}
                height={{ custom: 30 }}
                width={{ custom: 30 }}
                alignItems="center"
                justifyContent="center"
              >
                <Text color="labelTertiary" size="17pt" weight="heavy">
                  􀆈
                </Text>
              </Box>
              <Box position="absolute" pointerEvents="none">
                <AnimatedSpinner
                  color={blue}
                  isLoading={preparing}
                  requireSrc={require('@/assets/swapSpinner.png')}
                  scaleInFrom={1}
                  size={32}
                />
              </Box>
            </Box>
            <SolanaSwapCard
              token={output}
              bottomInput
              nativeValue={nativeValue(output, outputAmount)}
              amount={outputAmount}
              balance={
                !output || outputBalance === undefined
                  ? 'No Balance'
                  : `${handleSignificantDecimals(formatUnits(outputBalance, output.decimals), output.decimals)} ${output.symbol}`
              }
              onSelect={() => {
                if (!locked) {
                  setPicker('output');
                }
              }}
            />
            <Box padding="20px" width="full" gap={16}>
              {error && !insufficientFunds && !preparing && (
                <Box alignItems="center">
                  <SwapWarningView
                    title={warningTitle}
                    subtitle={warningSubtitle}
                    titleStyle={{ color: warningColor, textAlign: 'center' }}
                    subtitleStyle={{ opacity: 0 }}
                    style={{ alignItems: 'center' }}
                  />
                </Box>
              )}
              {reviewing && trade && (
                <Box gap={12} testID="solana-swap-review">
                  <Text color="label" size="17pt" weight="bold">
                    Review swap
                  </Text>
                  <Text color="labelSecondary" size="15pt" weight="medium">
                    Spend: {formatUnits(trade.input, trade.inputAsset.decimals)} {trade.inputAsset.symbol} on {trade.inputAsset.network}
                  </Text>
                  <Text color="labelSecondary" size="15pt" weight="medium">
                    Receive: {formatUnits(trade.prepared.review.output.amount, trade.outputAsset.decimals)} {trade.outputAsset.symbol}
                  </Text>
                  <Text color="labelSecondary" size="15pt" weight="medium">
                    Minimum received: {formatUnits(trade.prepared.review.output.minimumAmount ?? 0n, trade.outputAsset.decimals)}{' '}
                    {trade.outputAsset.symbol}
                  </Text>
                  <Text color="labelSecondary" size="13pt" weight="medium">
                    Recipient: {trade.outputAsset.chain === 'evm' ? trade.account.sourceEvmAddress : trade.account.address}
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
                    {input?.chain === 'evm'
                      ? 'Gas and provider fees sponsored. This route may authorize Rainbow EVM delegation.'
                      : 'Provider fees are sponsored.'}
                  </Text>
                </Box>
              )}
              {reviewing && !locked && (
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
            </Box>
          </>
        )}
      </ScrollView>
      {!picker && !reviewing && !locked && input && (
        <Box position="absolute" bottom={{ custom: BOTTOM_ACTION_BAR_HEIGHT + 16 }} width="full">
          <SolanaSwapAmountControls input={input} controller={controller} />
        </Box>
      )}
      {!picker && (
        <Box position="absolute" bottom={{ custom: Math.max(safeAreaInsetValues.bottom, 20) + 12 }} paddingHorizontal="20px" width="full">
          <Box flexDirection="row" alignItems="center" height={{ custom: 48 }}>
            {!reviewing && (
              <Box flexDirection="row" alignItems="center" gap={12} paddingRight="12px" testID="solana-swap-gas">
                <GasButtonView
                  selectedGas={
                    isNetworkFeeSponsored ? (
                      <SelectedGasView sponsored buyTokenColor={buttonAsset.value.highContrastColor} />
                    ) : (
                      <Text color="label" size="15pt" weight="heavy">
                        {i18n.t(i18n.l.swap.gas.network_fee)}
                      </Text>
                    )
                  }
                  estimatedFee={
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
                  }
                />
                <Box height={{ custom: 32 }}>
                  <Separator color={{ custom: isDarkMode ? SEPARATOR_COLOR : LIGHT_SEPARATOR_COLOR }} direction="vertical" thickness={1} />
                </Box>
              </Box>
            )}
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
          </Box>
        </Box>
      )}
      <SwapNavbarView title={title} />
    </Box>
  );
}
