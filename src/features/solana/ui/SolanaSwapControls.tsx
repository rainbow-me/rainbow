import React from 'react';

import MaskedView from '@react-native-masked-view/masked-view';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';

import { BalanceBadge } from '@/__swaps__/screens/Swap/components/BalanceBadge';
import { FadeMask } from '@/__swaps__/screens/Swap/components/FadeMask';
import { SwapActionButton } from '@/__swaps__/screens/Swap/components/SwapActionButton';
import { SwapAssetFields } from '@/__swaps__/screens/Swap/components/SwapAssetFields';
import { SwapCoinIconTextFallback } from '@/__swaps__/screens/Swap/components/SwapCoinIconTextFallback';
import { SwapInput } from '@/__swaps__/screens/Swap/components/SwapInput';
import { SwapNumberPadView } from '@/__swaps__/screens/Swap/components/SwapNumberPad';
import { SwapSliderView, type SwapSliderState } from '@/__swaps__/screens/Swap/components/SwapSlider';
import { GestureHandlerButton } from '@/components/buttons/GestureHandlerButton';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import { Box, Text, useColorMode } from '@/design-system';
import { SOLANA_NETWORK_COLOR, SOLANA_NETWORK_SHADOW_COLOR } from '@/features/solana/constants/networkAssets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { type SwapAsset } from '@/features/solana/core/swap';
import { addCommasToNumber } from '@/framework/ui/utils/addCommasToNumber';
import { handleSignificantDecimals } from '@/helpers/utilities';

import { type useSolanaSwapController } from './useSolanaSwapController';

const EVM_COLOR = { light: '#25292E', dark: '#677483' };
export function appearance(token: SwapAsset | null) {
  'worklet';
  const color = token?.chain === 'solana' ? SOLANA_NETWORK_COLOR : EVM_COLOR;
  return {
    color,
    highContrastColor: color,
    mixedShadowColor: token?.chain === 'solana' ? SOLANA_NETWORK_SHADOW_COLOR : color,
    textColor: { light: '#FFFFFF', dark: '#FFFFFF' },
    symbol: token?.symbol ?? '',
  };
}

export function SolanaSwapIcon({ token, size = 36 }: { token: SwapAsset | null; size?: number }) {
  const asset = useDerivedValue(() => appearance(token));
  if (token)
    return (
      <RainbowCoinIcon
        chainId={token.chain === 'evm' ? token.asset.chainId : SOLANA_CHAIN_ID}
        icon={token.iconUrl}
        symbol={token.symbol}
        size={size}
        chainSize={16}
        showBadge={size > 16 ? undefined : false}
      />
    );
  return <SwapCoinIconTextFallback asset={asset} height={size} width={size} style={{ borderRadius: size / 2, overflow: 'hidden' }} />;
}

export function SolanaSwapCard({
  token,
  amount,
  balance,
  nativeValue,
  onSelect,
  onMax,
  bottomInput,
}: {
  token: SwapAsset | null;
  amount: string;
  balance: string;
  nativeValue: string;
  onSelect: () => void;
  onMax?: () => void;
  bottomInput?: boolean;
}) {
  const asset = useDerivedValue(() => appearance(token));
  const progress = useSharedValue(0);
  const label = useDerivedValue(() => balance);
  const displayAmount = bottomInput && token ? handleSignificantDecimals(amount, token.decimals) : addCommasToNumber(amount, '0');
  const { isDarkMode } = useColorMode();
  const badge = <BalanceBadge label={label} />;
  return (
    <SwapInput asset={asset} progress={progress} otherInputProgress={progress} bottomInput={bottomInput}>
      <SwapAssetFields
        icon={
          <Box paddingRight="10px">
            <SolanaSwapIcon token={token} />
          </Box>
        }
        amount={
          <MaskedView
            maskElement={<FadeMask fadeEdgeInset={2} fadeWidth={8} height={36} side="right" />}
            style={{ alignItems: 'center', flexDirection: 'row', height: 36, pointerEvents: 'box-only' }}
          >
            <Text color="label" size="30pt" weight="bold" numberOfLines={1} ellipsizeMode="clip">
              {displayAmount}
            </Text>
          </MaskedView>
        }
        action={
          <SwapActionButton
            asset={asset}
            disableShadow={isDarkMode}
            hugContent
            label={token ? token.symbol : 'Select'}
            onPressJS={onSelect}
            rightIcon="􀆏"
            small
          />
        }
        nativeValue={
          <Text color="labelTertiary" size="17pt" weight="heavy">
            {nativeValue}
          </Text>
        }
        balance={
          onMax ? (
            <GestureHandlerButton hitSlop={6} onPressJS={onMax}>
              {badge}
            </GestureHandlerButton>
          ) : (
            badge
          )
        }
      />
    </SwapInput>
  );
}

export const SolanaSwapAmountControls = React.memo(function SolanaSwapAmountControls({
  input,
  controller,
}: {
  input: SwapAsset;
  controller: ReturnType<typeof useSolanaSwapController>;
}) {
  const { internalSelectedInputAsset } = controller;
  const inputAppearance = useDerivedValue(() => ({
    ...appearance(input),
    maxSwappableAmount: internalSelectedInputAsset.value?.maxSwappableAmount ?? '0',
  }));
  const state: SwapSliderState = {
    ...controller,
    AnimatedSwapStyles: { hideWhileReviewingOrConfiguringGas: { opacity: 1, pointerEvents: 'auto' } },
    internalSelectedInputAsset: inputAppearance,
    internalSelectedOutputAsset: inputAppearance,
  };
  return (
    <Box width="full" testID="solana-swap-amount-controls">
      <SwapSliderView state={state} icon={<SolanaSwapIcon token={input} size={16} />} />
      <SwapNumberPadView
        canDelete={controller.numberPad.canDelete}
        addNumber={controller.numberPad.addNumber}
        addDecimalPoint={controller.numberPad.addDecimalPoint}
        deleteLastCharacter={controller.numberPad.deleteLastCharacter}
      />
    </Box>
  );
});
