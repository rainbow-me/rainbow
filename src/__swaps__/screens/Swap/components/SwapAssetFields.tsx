import React, { useState } from 'react';
import { StyleSheet } from 'react-native';

import Clipboard from '@react-native-clipboard/clipboard';
import MaskedView from '@react-native-masked-view/masked-view';
import { runOnJS, useAnimatedReaction, useDerivedValue } from 'react-native-reanimated';

import { GestureHandlerButton } from '@/components/buttons/GestureHandlerButton';
import { AnimatedText, Box, Column, Columns, Stack, useColorMode } from '@/design-system';
import * as i18n from '@/languages';

import { useSwapContext } from '../providers/swap-context';
import { AnimatedSwapCoinIcon } from './AnimatedSwapCoinIcon';
import { BalanceBadge } from './BalanceBadge';
import { CopyPasteMenu } from './CopyPasteMenu';
import { FadeMask } from './FadeMask';
import { SwapActionButton } from './SwapActionButton';
import { SwapInputValuesCaret } from './SwapInputValuesCaret';
import { SwapNativeInput } from './SwapNativeInput';

const SELECT_LABEL = i18n.t(i18n.l.swap.select);
const NO_BALANCE_LABEL = i18n.t(i18n.l.swap.no_balance);
const TOKEN_TO_SWAP_LABEL = i18n.t(i18n.l.swap.token_to_swap);
const TOKEN_TO_GET_LABEL = i18n.t(i18n.l.swap.token_to_get);

export function SwapAssetFields({ output = false }: { output?: boolean }) {
  const state = useSwapContext();
  const { inputActionsDisabled, onOutputInputDisabled: handleTapWhileDisabled, SwapNavigation } = state;
  const { isDarkMode } = useColorMode();
  const { focusedInput, SwapInputController, SwapTextStyles, outputQuotesAreDisabled } = state;
  const asset = output ? state.internalSelectedOutputAsset : state.internalSelectedInputAsset;
  const amountKey = output ? 'outputAmount' : 'inputAmount';
  const amount = output ? SwapInputController.formattedOutputAmount : SwapInputController.formattedInputAmount;
  const textStyle = output ? SwapTextStyles.outputAmountTextStyle : SwapTextStyles.inputAmountTextStyle;
  const disabled = useDerivedValue(() => inputActionsDisabled.value || (output && outputQuotesAreDisabled.value));
  const [isPasteEnabled, setIsPasteEnabled] = useState(() => !disabled.value);
  useAnimatedReaction(
    () => !disabled.value,
    value => runOnJS(setIsPasteEnabled)(value),
    []
  );
  const label = useDerivedValue(() => asset.value?.symbol ?? (!asset.value ? SELECT_LABEL : ''));
  const balanceLabel = useDerivedValue(() => {
    const selected = asset.value;
    const hasBalance = Number(selected?.balance.amount) > 0 && selected?.balance.display;
    return selected ? (hasBalance && selected.balance.display) || NO_BALANCE_LABEL : output ? TOKEN_TO_GET_LABEL : TOKEN_TO_SWAP_LABEL;
  });
  const badge = <BalanceBadge label={balanceLabel} />;

  return (
    <Stack space="16px">
      <Columns alignHorizontal="justify" alignVertical="center">
        <Column width="content">
          <Box paddingRight="10px">
            <AnimatedSwapCoinIcon assetType={output ? 'output' : 'input'} size={36} chainSize={16} />
          </Box>
        </Column>
        <CopyPasteMenu
          onCopy={() => Clipboard.setString(amount.value)}
          onPaste={
            isPasteEnabled
              ? text => {
                  if (disabled.value) return;
                  const numericValue = text && +text.replaceAll(',', '');
                  if (!numericValue) return;
                  SwapInputController.inputMethod.value = amountKey;
                  SwapInputController.inputValues.modify(values => {
                    'worklet';
                    // Reanimated does not capture a variable used only as a computed key in an object literal.
                    const next = { ...values };
                    next[amountKey] = numericValue;
                    return next;
                  });
                }
              : undefined
          }
        >
          <GestureHandlerButton
            disableHaptics
            disableScale
            onPressWorklet={() => {
              'worklet';
              if (inputActionsDisabled.value) return;
              if (disabled.value) {
                if (handleTapWhileDisabled) runOnJS(handleTapWhileDisabled)();
              } else focusedInput.value = amountKey;
            }}
          >
            <MaskedView maskElement={<FadeMask fadeEdgeInset={2} fadeWidth={8} height={36} side="right" />} style={styles.inputTextMask}>
              <AnimatedText
                testID={output ? undefined : 'swap-asset-amount'}
                ellipsizeMode="clip"
                numberOfLines={1}
                size="30pt"
                style={textStyle}
                weight="bold"
              >
                {amount}
              </AnimatedText>
              <SwapInputValuesCaret inputCaretType={amountKey} disabled={disabled} />
            </MaskedView>
          </GestureHandlerButton>
        </CopyPasteMenu>
        <Column width="content">
          <SwapActionButton
            testID={output ? 'swap-output-asset-action-button' : 'swap-input-asset-action-button'}
            asset={asset}
            disableShadow={isDarkMode}
            hugContent
            label={label}
            onPressWorklet={output ? SwapNavigation.handleOutputPress : SwapNavigation.handleInputPress}
            rightIcon="􀆏"
            small
          />
        </Column>
      </Columns>
      <Columns alignHorizontal="justify" alignVertical="center" space="10px">
        <SwapNativeInput nativeInputType={output ? 'outputNativeValue' : 'inputNativeValue'} />
        <Column width="content">
          {output ? (
            badge
          ) : (
            <GestureHandlerButton
              hitSlop={6}
              onPressWorklet={() => {
                'worklet';
                if (!inputActionsDisabled.value) SwapInputController.setValueToMaxSwappableAmount();
              }}
            >
              {badge}
            </GestureHandlerButton>
          )}
        </Column>
      </Columns>
    </Stack>
  );
}

const styles = StyleSheet.create({
  inputTextMask: { alignItems: 'center', flexDirection: 'row', height: 36, pointerEvents: 'box-only' },
});
