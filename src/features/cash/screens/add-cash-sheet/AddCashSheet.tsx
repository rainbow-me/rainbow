import React, { memo, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { destroyStore, shallowEqual, useStableValue } from '@storesjs/stores';
import Animated, { FadeIn } from 'react-native-reanimated';
import { ScreenCornerRadius } from 'react-native-screen-corner-radius';

import { analytics } from '@/analytics';
import { toAnalyticsAmount } from '@/analytics/utils';
import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { NumberPad } from '@/components/number-pad/NumberPad';
import {
  DEFAULT_HANDLE_COLOR_DARK,
  DEFAULT_HANDLE_COLOR_LIGHT,
  PANEL_BACKGROUND_LIGHT,
  PanelSheet,
} from '@/components/PanelSheet/PanelSheet';
import { Box, globalColors, Inline, Text, useColorMode } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { CASH_GREEN, CashIcon } from '@/features/cash/components/CashIcon';
import {
  createAddCashEstimateStore,
  getAddCashQuoteState,
  type AddCashQuoteState,
} from '@/features/cash/stores/createAddCashEstimateStore';
import { formatUsd } from '@/features/currency/utils/formatUsd';
import { useCleanup } from '@/hooks/useCleanup';
import * as i18n from '@/languages';
import { useAccountAddress } from '@/state/wallets/walletsStore';
import { THICK_BORDER_WIDTH } from '@/styles/constants';
import { DEVICE_HEIGHT, DEVICE_WIDTH } from '@/utils/deviceUtils';
import safeAreaInsetValues from '@/utils/safeAreaInsetValues';
import { sanitizeAmount } from '@/worklets/strings';

import { AccountAvatar } from './AccountAvatar';
import { ADD_CASH_MIN_AMOUNT_USD } from './addCashAmountModel';
import { AmountDisplay } from './AmountDisplay';
import { useAddCashAmount } from './useAddCashAmount';

type AddCashAmount = ReturnType<typeof useAddCashAmount>;
type AddCashEstimateStore = ReturnType<typeof createAddCashEstimateStore>;

const l = i18n.l.cash.add_cash_screen;

/** The design's 9–17% `CASH_GREEN` tint over black, flattened to the solid color the amount's edge masks need. */
const BACKGROUND_DARK = '#01190B';
/** `CASH_GREEN` under a 30% black overlay. */
const BUTTON_GREEN = '#067E37';

const ACTION_BUTTON_HEIGHT = 48;
const ACTION_BUTTON_INSET = 32;
const RECEIVE_ROW_HEIGHT = 28;
const MIN_AMOUNT_LABEL = formatUsd(String(ADD_CASH_MIN_AMOUNT_USD), { decimals: 0 });
const RETRY_HIT_SLOP = { bottom: 12, left: 12, right: 12, top: 12 };
const PILL_FADE_IN = FadeIn.duration(150);

function useAddCashQuote(amount: AddCashAmount, estimateStore: AddCashEstimateStore): AddCashQuoteState {
  const amountInput = amount.useAddCashStore(s => s.amount);
  return estimateStore(s => getAddCashQuoteState(amountInput, s), shallowEqual);
}

function KeypadHandle() {
  const { isDarkMode } = useColorMode();
  const handleColor = isDarkMode ? DEFAULT_HANDLE_COLOR_DARK : DEFAULT_HANDLE_COLOR_LIGHT;

  return (
    <Box alignItems="center" paddingBottom="8px" style={{ paddingTop: safeAreaInsetValues.top + 8 }}>
      <Box style={[styles.handle, { backgroundColor: handleColor }]} />
    </Box>
  );
}

function AddCashHeader() {
  return (
    <Box alignItems="center" flexDirection="row" justifyContent="space-between" paddingHorizontal="24px" paddingTop="4px">
      <Inline alignVertical="center" space="12px">
        <CashIcon size={44} />
        <Text color="label" size="22pt" weight="heavy">
          {i18n.t(i18n.l.cash.add_cash)}
        </Text>
      </Inline>
      <AccountAvatar />
    </Box>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <Box
      alignItems="center"
      as={Animated.View}
      background="fillQuaternary"
      borderColor="separatorTertiary"
      borderRadius={RECEIVE_ROW_HEIGHT / 2}
      borderWidth={THICK_BORDER_WIDTH}
      entering={PILL_FADE_IN}
      flexDirection="row"
      height={{ custom: RECEIVE_ROW_HEIGHT }}
      justifyContent="center"
      paddingHorizontal="10px"
    >
      {children}
    </Box>
  );
}

function PillContent({ children }: { children: React.ReactNode }) {
  return <Animated.View entering={PILL_FADE_IN}>{children}</Animated.View>;
}

function ReceiveContent({ isUpdating, receive }: { isUpdating: boolean; receive: string }) {
  const amount = formatUsd(receive);
  return (
    <View
      accessibilityHint={isUpdating ? i18n.t(l.updating) : undefined}
      accessibilityLabel={i18n.t(l.receive_about, { amount })}
      accessible
      style={isUpdating ? styles.updating : undefined}
      testID="add-cash-receive"
    >
      <Inline alignVertical="center" space="4px">
        <Text color="labelTertiary" size="15pt" weight="bold">
          {i18n.t(l.receive)}
        </Text>
        <Text color="labelSecondary" numberOfLines={1} size="15pt" weight="bold">
          {`~${amount}`}
        </Text>
      </Inline>
    </View>
  );
}

function ReceiveRow({ amount, estimateStore }: { amount: AddCashAmount; estimateStore: AddCashEstimateStore }) {
  const quote = useAddCashQuote(amount, estimateStore);
  const receive = quote.reason === 'ready' ? quote.receive : quote.reason === 'loading' ? quote.previousReceive : null;

  const retry = useCallback(() => {
    void estimateStore.getState().fetch(undefined, { force: true });
  }, [estimateStore]);

  return (
    <Box alignItems="center" height={{ custom: RECEIVE_ROW_HEIGHT }} justifyContent="center" paddingHorizontal="24px">
      {quote.reason !== 'empty' && (
        <Pill>
          {quote.reason === 'belowMin' && (
            <PillContent>
              <Text color="labelTertiary" size="15pt" testID="add-cash-minimum" weight="bold">
                {i18n.t(l.minimum, { amount: MIN_AMOUNT_LABEL })}
              </Text>
            </PillContent>
          )}
          {quote.reason === 'loading' && receive === null && (
            <PillContent>
              <Inline alignVertical="center" space="4px">
                <Text color="labelQuaternary" size="15pt" weight="bold">
                  {i18n.t(l.receive)}
                </Text>
                <Box background="fillSecondary" borderRadius={5} height={{ custom: 10 }} width={{ custom: 56 }} />
              </Inline>
            </PillContent>
          )}
          {receive !== null && (
            <PillContent>
              <ReceiveContent isUpdating={quote.reason === 'loading'} receive={receive} />
            </PillContent>
          )}
          {quote.reason === 'error' && (
            <PillContent>
              <Inline alignVertical="center" space="6px">
                <Text color="labelTertiary" numberOfLines={1} size="15pt" weight="bold">
                  {i18n.t(l.estimate_error)}
                </Text>
                <View accessibilityLabel={i18n.t(l.retry)} accessibilityRole="button" accessible testID="add-cash-estimate-retry">
                  <ButtonPressAnimation hitSlop={RETRY_HIT_SLOP} onPress={retry} scaleTo={0.9}>
                    <Text color="blue" size="15pt" weight="heavy">
                      {i18n.t(l.retry)}
                    </Text>
                  </ButtonPressAnimation>
                </View>
              </Inline>
            </PillContent>
          )}
        </Pill>
      )}
    </Box>
  );
}

function AddWithApplePayButton({ amount, estimateStore }: { amount: AddCashAmount; estimateStore: AddCashEstimateStore }) {
  const { isDarkMode } = useColorMode();
  const isEnabled = useAddCashQuote(amount, estimateStore).reason === 'ready';

  const handlePress = useCallback(() => {
    analytics.track(analytics.event.cashAmountEntered, {
      amount: toAnalyticsAmount(amount.useAddCashStore.getState().amount),
      entryMode: 'keypad',
    });
  }, [amount.useAddCashStore]);

  return (
    <View
      accessibilityLabel={i18n.t(l.add_with, { payment_method: 'Apple Pay' })}
      accessibilityRole="button"
      accessibilityState={{ disabled: !isEnabled }}
      accessible
      testID="add-cash-apple-pay-button"
    >
      <ButtonPressAnimation disabled={!isEnabled} onPress={handlePress} scaleTo={0.96}>
        <Box
          alignItems="center"
          background={!isEnabled && !isDarkMode ? 'fillTertiary' : undefined}
          borderRadius={ACTION_BUTTON_HEIGHT / 2}
          height={{ custom: ACTION_BUTTON_HEIGHT }}
          justifyContent="center"
          style={isEnabled ? styles.buttonEnabled : isDarkMode ? styles.buttonDisabledDark : undefined}
        >
          <Text align="center" color={isEnabled ? { custom: globalColors.white100 } : 'labelTertiary'} size="20pt" weight="heavy">
            {i18n.t(l.add_with, { payment_method: '􀣺Pay' })}
          </Text>
        </Box>
      </ButtonPressAnimation>
    </View>
  );
}

export const AddCashSheet = memo(function AddCashSheet() {
  const { isDarkMode } = useColorMode();
  const accountAddress = useAccountAddress();
  const amount = useAddCashAmount();
  const estimateStore = useStableValue(() => createAddCashEstimateStore(amount.useAddCashStore, accountAddress));

  useCleanup(() => {
    destroyStore(estimateStore, { clearQueryCache: true });
  }, [estimateStore]);

  const backgroundColor = isDarkMode ? BACKGROUND_DARK : PANEL_BACKGROUND_LIGHT;

  return (
    <PanelSheet
      borderBottomRadius={ScreenCornerRadius}
      borderTopRadius={ScreenCornerRadius}
      bottomOffset={0}
      height={DEVICE_HEIGHT}
      innerBorderWidth={0}
      panelStyle={[styles.panel, { backgroundColor }]}
      showHandle={false}
    >
      <KeypadHandle />
      <AddCashHeader />

      <Box style={styles.amountArea}>
        <AmountDisplay backgroundColor={backgroundColor} displayedAmount={amount.displayedAmount} shakeOffset={amount.shakeOffset} />
      </Box>

      <ReceiveRow amount={amount} estimateStore={estimateStore} />

      <Box paddingBottom="8px" paddingTop="20px">
        <NumberPad
          activeFieldId={amount.activeFieldId}
          fields={amount.fields}
          onBeforeChange={amount.onBeforeChange}
          onInputRejected={amount.onInputRejected}
          onValueChange={amount.onValueChange}
          stripFormatting={sanitizeAmount}
        />
      </Box>

      <Box
        paddingBottom={{ custom: Math.max(safeAreaInsetValues.bottom, ACTION_BUTTON_INSET) }}
        paddingHorizontal={{ custom: ACTION_BUTTON_INSET }}
      >
        <AddWithApplePayButton amount={amount} estimateStore={estimateStore} />
      </Box>
    </PanelSheet>
  );
});

const styles = StyleSheet.create({
  amountArea: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    // The design sets the amount 16 pt above the center of the space between the header and the receive row.
    paddingBottom: 32,
  },
  buttonDisabledDark: {
    backgroundColor: opacity(CASH_GREEN, 0.1),
  },
  buttonEnabled: {
    backgroundColor: BUTTON_GREEN,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 2,
    shadowColor: CASH_GREEN,
    shadowOffset: { height: 0, width: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
  },
  handle: {
    borderRadius: 3,
    height: 5,
    width: 36,
  },
  panel: {
    width: DEVICE_WIDTH,
  },
  updating: {
    opacity: 0.5,
  },
});
