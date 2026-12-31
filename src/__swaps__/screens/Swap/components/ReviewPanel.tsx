import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';

import { AnimatedChainImage } from '@/__swaps__/screens/Swap/components/AnimatedChainImage';
import { ReviewGasButton } from '@/__swaps__/screens/Swap/components/GasButton';
import { useSdkSwapNetworkFee } from '@/__swaps__/screens/Swap/hooks/useSdkSwapNetworkFee';
import { NavigationSteps } from '@/__swaps__/screens/Swap/hooks/useSwapNavigation';
import { SPRING_CONFIGS } from '@/components/animations/animationConfigs';
import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { GestureHandlerButton } from '@/components/buttons/GestureHandlerButton';
import {
  AnimatedText,
  Bleed,
  Box,
  Column,
  Columns,
  Inline,
  Separator,
  Stack,
  Text,
  TextIcon,
  useColorMode,
  useForegroundColor,
} from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { useWillExecuteDelegation, willExecuteDelegation } from '@/features/delegation/utils/willDelegate';
import { useEstimatedGasTime } from '@/features/gas/hooks/useEstimatedGasTime';
import { useSelectedGasSpeed } from '@/features/gas/hooks/useSelectedGas';
import { backendNetworksActions } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { convertRawAmountToBalance, convertRawAmountToBalanceWorklet, handleSignificantDecimals, multiply } from '@/helpers/utilities';
import * as i18n from '@/languages';
import { useNavigation } from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useIsSponsoredSwap } from '@/state/swaps/sponsoredSwapStore';
import { swapsStore, useSwapsStore } from '@/state/swaps/swapsStore';
import { getAccountAddress, useAccountAddress } from '@/state/wallets/walletsStore';
import { THICK_BORDER_WIDTH } from '@/styles/constants';
import { type CrosschainQuote, type Quote, type QuoteError } from '@rainbow-me/swaps';

import { REVIEW_SHEET_ROW_HEIGHT } from '../constants';
import { useSwapContext } from '../providers/swap-context';
import { EstimatedSwapGasFee, EstimatedSwapGasFeeSlot } from './EstimatedSwapGasFee';
import { UnmountOnAnimatedReaction } from './UnmountOnAnimatedReaction';

const MINIMUM_RECEIVED_LABEL = i18n.t(i18n.l.expanded_state.swap_details_v2.minimum_received);
const MAXIMUM_SOLD_LABEL = i18n.t(i18n.l.expanded_state.swap_details_v2.maximum_sold);

const RainbowFee = () => {
  const { isDarkMode } = useColorMode();
  const { isFetching, isQuoteStale, quote } = useSwapContext();

  const unknownLabel = i18n.t(i18n.l.swap.unknown);
  const index = useSharedValue(0);
  const rainbowFee = useSharedValue<string[]>([unknownLabel, unknownLabel]);

  const feeToDisplay = useDerivedValue(() => {
    return rainbowFee.value[index.value];
  });

  const swapIndex = () => {
    'worklet';
    index.value = 1 - index.value;
  };

  const calculateRainbowFeeFromQuoteData = useCallback(
    (quote: Quote | CrosschainQuote) => {
      const feePercentage = convertRawAmountToBalance(quote.feePercentageBasisPoints, {
        decimals: 18,
      }).amount;

      const { display: feeDisplay } = convertRawAmountToBalance(quote.fee.toString(), {
        decimals: quote?.feeTokenAsset?.decimals || 18,
        symbol: quote?.feeTokenAsset?.symbol || 'ETH',
      });

      rainbowFee.value = [feeDisplay, `${handleSignificantDecimals(multiply(feePercentage, 100), 2)}%`];
    },
    [rainbowFee]
  );

  useAnimatedReaction(
    () => ({ isFetching: isFetching.value, isQuoteStale: isQuoteStale.value, quote: quote.value }),
    current => {
      if (!current.isQuoteStale && !current.isFetching && current.quote && !(current.quote as QuoteError)?.error) {
        runOnJS(calculateRainbowFeeFromQuoteData)(current.quote as Quote | CrosschainQuote);
      }
    },
    []
  );

  return (
    <Bleed space="12px">
      <GestureHandlerButton onPressWorklet={swapIndex}>
        <Box padding="12px">
          <AnimatedText align="right" color={isDarkMode ? 'labelSecondary' : 'label'} size="15pt" weight="bold">
            {feeToDisplay}
          </AnimatedText>
        </Box>
      </GestureHandlerButton>
    </Bleed>
  );
};

function EstimatedGasFee() {
  return <EstimatedSwapGasFee align="left" color="label" size="15pt" weight="heavy" />;
}

function EstimatedArrivalTime() {
  const chainId = useSwapsStore(s => s.inputAsset?.chainId || ChainId.mainnet);
  const speed = useSelectedGasSpeed(chainId);
  const { data: estimatedTime } = useEstimatedGasTime({ chainId, speed });
  if (!estimatedTime) return null;
  return (
    <Text align="right" color={'labelTertiary'} size="15pt" weight="bold">
      {estimatedTime}
    </Text>
  );
}

export const SlippageRow = () => {
  const { navigate } = useNavigation();
  const { SwapSettings } = useSwapContext();

  const labelTertiary = useForegroundColor('labelTertiary');
  const separator = useForegroundColor('separator');

  const handleDecrementSlippage = () => {
    'worklet';
    SwapSettings.onUpdateSlippage('minus');
  };

  const handleIncrementSlippage = () => {
    'worklet';
    SwapSettings.onUpdateSlippage('plus');
  };

  const openSlippageExplainer = useCallback(() => {
    navigate(Routes.EXPLAIN_SHEET, {
      type: 'slippage',
    });
  }, [navigate]);

  return (
    <Box height={{ custom: REVIEW_SHEET_ROW_HEIGHT }} justifyContent="center">
      <Inline wrap={false} horizontalSpace="10px" alignVertical="center" alignHorizontal="justify">
        <Inline wrap={false} alignHorizontal="left" horizontalSpace="12px" alignVertical="center">
          <TextIcon color="labelTertiary" height={9} size="icon 13px" weight="bold" width={16}>
            􀘩
          </TextIcon>
          <Inline horizontalSpace="4px" alignVertical="center">
            <Text color="labelTertiary" weight="semibold" size="15pt">
              {i18n.t(i18n.l.exchange.slippage_tolerance)}
            </Text>
            <Bleed space="12px">
              <ButtonPressAnimation onPress={openSlippageExplainer} scaleTo={0.8}>
                <Text
                  align="center"
                  color={{ custom: opacity(labelTertiary, 0.24) }}
                  size="icon 13px"
                  style={{ padding: 12, top: 0.5 }}
                  weight="semibold"
                >
                  􀅴
                </Text>
              </ButtonPressAnimation>
            </Bleed>
          </Inline>
        </Inline>

        <Box alignItems="center" flexDirection="row">
          <Bleed horizontal="12px" vertical="8px">
            <GestureHandlerButton onPressWorklet={handleDecrementSlippage} testID="slippage-decrement-button">
              <Box paddingHorizontal="12px" paddingVertical="8px">
                <Box
                  style={{
                    alignItems: 'center',
                    borderColor: opacity(separator, 0.06),
                    borderWidth: 1,
                    justifyContent: 'center',
                  }}
                  height={{ custom: 16 }}
                  width={{ custom: 20 }}
                  borderRadius={8}
                  background="fillSecondary"
                >
                  <Text weight="black" size="icon 10px" color="labelTertiary" align="center">
                    􀅽
                  </Text>
                </Box>
              </Box>
            </GestureHandlerButton>
          </Bleed>

          <Box
            alignItems="center"
            flexDirection="row"
            gap={1}
            justifyContent="center"
            paddingHorizontal="8px"
            style={{ minWidth: 60, pointerEvents: 'none', zIndex: -1 }}
          >
            <AnimatedText align="center" color="labelSecondary" size="15pt" weight="bold">
              {SwapSettings.slippage}
            </AnimatedText>
            <Text align="center" color="labelSecondary" size="15pt" weight="bold">
              %
            </Text>
          </Box>

          <Bleed horizontal="12px" vertical="8px">
            <GestureHandlerButton onPressWorklet={handleIncrementSlippage} testID="slippage-increment-button">
              <Box paddingHorizontal="12px" paddingVertical="8px">
                <Box
                  style={{
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: opacity(separator, 0.06),
                    justifyContent: 'center',
                  }}
                  height={{ custom: 16 }}
                  width={{ custom: 20 }}
                  borderRadius={8}
                  background="fillSecondary"
                >
                  <Text weight="black" size="icon 10px" color="labelTertiary" align="center">
                    􀅼
                  </Text>
                </Box>
              </Box>
            </GestureHandlerButton>
          </Bleed>
        </Box>
      </Inline>
    </Box>
  );
};

export function ReviewPanel() {
  const { isDarkMode } = useColorMode();
  const {
    sdk: { trade },
    isSdkRoute,
    configProgress,
    lastTypedInput,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    quote,
  } = useSwapContext();
  const evmSponsored = useIsSponsoredSwap();
  const shouldShowGasRow = isSdkRoute || !evmSponsored;

  const separator = useForegroundColor('separator');

  const chainLabels = backendNetworksActions.getChainsLabel();
  const unknown = i18n.t(i18n.l.swap.unknown);

  const chainName = useDerivedValue(() => chainLabels[internalSelectedInputAsset.value?.chainId ?? ChainId.mainnet]);

  const minReceivedOrMaxSoldLabel = useDerivedValue(() => {
    const isInputBasedTrade = lastTypedInput.value === 'inputAmount' || lastTypedInput.value === 'inputNativeValue';
    return isInputBasedTrade ? MINIMUM_RECEIVED_LABEL : MAXIMUM_SOLD_LABEL;
  });

  const sdkMinimum = trade?.prepared.review.output.minimumAmount;
  const sdkMinimumDisplay =
    sdkMinimum === undefined || !trade ? unknown : convertRawAmountToBalanceWorklet(sdkMinimum.toString(), trade.outputAsset).display;
  const minReceivedOrMaxSoldValue = useDerivedValue(() => {
    if (isSdkRoute) return sdkMinimumDisplay;
    const isInputBasedTrade = lastTypedInput.value === 'inputAmount' || lastTypedInput.value === 'inputNativeValue';
    if (!quote.value || (quote.value as QuoteError)?.error) {
      return unknown;
    }

    const validQuote = quote.value as Quote;

    if (isInputBasedTrade && internalSelectedOutputAsset.value) {
      const minReceived = validQuote.buyAmountDisplayMinimum || validQuote.buyAmountMinusFees;
      const { display: minReceivedDisplay } = convertRawAmountToBalanceWorklet(minReceived.toString(), internalSelectedOutputAsset.value);
      return minReceivedDisplay;
    } else if (!isInputBasedTrade && internalSelectedInputAsset.value) {
      const maxSold = validQuote.sellAmountDisplay || validQuote.sellAmountMinusFees;
      const { display: maxSoldDisplay } = convertRawAmountToBalanceWorklet(maxSold.toString(), internalSelectedInputAsset.value);
      return maxSoldDisplay;
    }

    return unknown;
  });

  const styles = useAnimatedStyle(() => {
    return {
      display: configProgress.value !== NavigationSteps.SHOW_REVIEW ? 'none' : 'flex',
      pointerEvents: configProgress.value !== NavigationSteps.SHOW_REVIEW ? 'none' : 'auto',
      opacity:
        configProgress.value === NavigationSteps.SHOW_REVIEW
          ? withDelay(120, withSpring(1, SPRING_CONFIGS.springConfig))
          : withSpring(0, SPRING_CONFIGS.springConfig),
    };
  });

  return (
    <Box as={Animated.View} paddingHorizontal="12px" zIndex={12} style={[styles, { flex: 1 }]} testID="review-panel" width="full">
      <Stack alignHorizontal="center" space="24px">
        <Text align="center" weight="heavy" color="label" size="20pt" style={{ paddingBottom: 4 }}>
          {i18n.t(i18n.l.expanded_state.swap_details.review)}
        </Text>

        <Box gap={24} justifyContent="space-between" width="full">
          <Inline horizontalSpace="10px" alignVertical="center" alignHorizontal="justify" testID="review-panel-network-label">
            <Inline horizontalSpace="12px" alignVertical="center">
              <TextIcon color="labelTertiary" height={9} size="icon 13px" weight="bold" width={16}>
                􀤆
              </TextIcon>
              <Text color="labelTertiary" weight="semibold" size="15pt">
                {i18n.t(i18n.l.settings.network)}
              </Text>
            </Inline>

            <Inline alignVertical="center" horizontalSpace="6px" wrap={false}>
              <View style={sx.chainBadgeContainer}>
                <AnimatedChainImage showMainnetBadge assetType="input" size={16} />
              </View>
              <AnimatedText
                align="right"
                color={isDarkMode ? 'labelSecondary' : 'label'}
                size="15pt"
                weight="bold"
                style={{ textTransform: 'capitalize' }}
              >
                {chainName}
              </AnimatedText>
            </Inline>
          </Inline>

          <Columns space="10px" alignVertical="center" alignHorizontal="justify">
            <Column width="content">
              <Box alignItems="center" flexDirection="row" gap={12} testID="review-panel-min-received-or-max-sold-label">
                <TextIcon color="labelTertiary" height={9} size="icon 13px" weight="bold" width={16}>
                  􀄩
                </TextIcon>
                <AnimatedText color="labelTertiary" weight="semibold" size="15pt">
                  {minReceivedOrMaxSoldLabel}
                </AnimatedText>
              </Box>
            </Column>

            <Column>
              <AnimatedText align="right" color={isDarkMode ? 'labelSecondary' : 'label'} numberOfLines={1} size="15pt" weight="bold">
                {minReceivedOrMaxSoldValue}
              </AnimatedText>
            </Column>
          </Columns>

          <Columns space="10px" alignVertical="center" alignHorizontal="justify">
            <Column width="content">
              <Box alignItems="center" flexDirection="row" gap={12} testID="review-panel-rainbow-fee-label">
                <TextIcon color="labelTertiary" height={9} size="icon 13px" weight="bold" width={16}>
                  􀘾
                </TextIcon>
                <Text color="labelTertiary" weight="semibold" size="15pt">
                  {i18n.t(i18n.l.expanded_state.swap_details_v2.rainbow_fee)}
                </Text>
              </Box>
            </Column>

            <Column width="content">
              {isSdkRoute ? (
                <Text color="labelSecondary" size="15pt" weight="bold">
                  {/* The SDK doesn't expose the Rainbow fee yet, and the user pays it even when gas is free. */}
                  {unknown}
                </Text>
              ) : (
                <RainbowFee />
              )}
            </Column>
          </Columns>

          <Separator color={{ custom: opacity(separator, 0.03) }} thickness={THICK_BORDER_WIDTH} />

          {isSdkRoute ? (
            <Inline alignVertical="center" alignHorizontal="justify" horizontalSpace="10px" wrap={false}>
              <Text color="labelTertiary" weight="semibold" size="15pt">
                {i18n.t(i18n.l.modal.tx_confirm_recipient)}
              </Text>
              <Box style={{ flex: 1 }}>
                <Text align="right" color="labelSecondary" size="13pt" weight="bold" numberOfLines={2}>
                  {trade ? (isEvmChainId(trade.outputAsset.chainId) ? trade.account.sourceEvmAddress : trade.account.address) : unknown}
                </Text>
              </Box>
            </Inline>
          ) : (
            <SlippageRow />
          )}

          {shouldShowGasRow && (
            <>
              <Separator color={{ custom: opacity(separator, 0.03) }} thickness={THICK_BORDER_WIDTH} />
              <ReviewGasRow />
            </>
          )}
        </Box>
      </Stack>
    </Box>
  );
}

function ReviewGasRow() {
  const { navigate } = useNavigation();
  const { configProgress, isSdkRoute } = useSwapContext();
  const { willDelegate: sdkWillDelegate } = useSdkSwapNetworkFee();
  const labelTertiary = useForegroundColor('labelTertiary');

  const openGasExplainer = useCallback(async () => {
    const chainsNativeAsset = backendNetworksActions.getChainsNativeAsset();
    const chainId = swapsStore.getState().inputAsset?.chainId ?? ChainId.mainnet;
    const nativeAsset = chainsNativeAsset[chainId];
    const { willDelegate } = isSdkRoute
      ? { willDelegate: sdkWillDelegate }
      : await willExecuteDelegation({ address: getAccountAddress(), chainId });

    navigate(Routes.EXPLAIN_SHEET, {
      chainId,
      type: willDelegate ? 'smart_wallet_activation' : 'gas',
      nativeAsset,
    });
  }, [isSdkRoute, navigate, sdkWillDelegate]);

  return (
    <Inline horizontalSpace="10px" alignVertical="center" alignHorizontal="justify" wrap={false}>
      <ButtonPressAnimation onPress={openGasExplainer} scaleTo={0.925}>
        <Stack space="10px">
          <Inline alignVertical="center" horizontalSpace="6px" wrap={false}>
            <View style={sx.chainBadgeContainer}>
              <AnimatedChainImage showMainnetBadge assetType="input" size={16} />
            </View>
            <UnmountOnAnimatedReaction
              isMountedWorklet={() => {
                'worklet';
                // only mounted when review panel is visible
                return configProgress.value === NavigationSteps.SHOW_REVIEW;
              }}
              placeholder={
                <Inline horizontalSpace="4px">
                  <EstimatedSwapGasFeeSlot text={i18n.t(i18n.l.swap.gas.loading)} align="left" color="label" size="15pt" weight="heavy" />
                  {null}
                </Inline>
              }
            >
              <Inline horizontalSpace="4px">
                <EstimatedGasFee />
                {!isSdkRoute && <EstimatedArrivalTime />}
              </Inline>
            </UnmountOnAnimatedReaction>
          </Inline>

          <Inline wrap={false} alignHorizontal="left" alignVertical="center" horizontalSpace="4px">
            {isSdkRoute ? <GasLabel willDelegate={sdkWillDelegate} /> : <EvmGasLabel />}
            <Text align="center" color={{ custom: opacity(labelTertiary, 0.24) }} size="icon 13px" weight="semibold">
              􀅴
            </Text>
          </Inline>
        </Stack>
      </ButtonPressAnimation>

      {!isSdkRoute && (
        <Inline alignVertical="center" horizontalSpace="8px">
          <ReviewGasButton />
        </Inline>
      )}
    </Inline>
  );
}

function EvmGasLabel() {
  const accountAddress = useAccountAddress();
  const inputChainId = useSwapsStore(s => s.inputAsset?.chainId ?? ChainId.mainnet);
  return <GasLabel willDelegate={useWillExecuteDelegation(accountAddress, inputChainId)} />;
}

function GasLabel({ willDelegate }: { willDelegate: boolean }) {
  return (
    <Text color="labelTertiary" size="13pt" weight="bold">
      {willDelegate ? i18n.t(i18n.l.expanded_state.swap_details_v2.smart_wallet_activation_fee) : i18n.t(i18n.l.gas.network_fee)}
    </Text>
  );
}

const sx = StyleSheet.create({
  chainBadgeContainer: {
    alignItems: 'center',
    height: 8,
    left: 8,
    justifyContent: 'center',
    top: 4,
    width: 16,
  },
});
