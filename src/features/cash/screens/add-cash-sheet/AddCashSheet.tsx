import React, { memo, useCallback, useEffect } from 'react';
import { Platform, requireNativeComponent, StyleSheet, View, type ViewProps } from 'react-native';

import { destroyStore, shallowEqual, useStableValue } from '@storesjs/stores';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { ScreenCornerRadius } from 'react-native-screen-corner-radius';

import { analytics } from '@/analytics';
import { toAnalyticsAmount } from '@/analytics/utils';
import { SPRING_CONFIGS } from '@/components/animations/animationConfigs';
import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { NumberPad } from '@/components/number-pad/NumberPad';
import {
  DEFAULT_HANDLE_COLOR_DARK,
  DEFAULT_HANDLE_COLOR_LIGHT,
  PANEL_BACKGROUND_LIGHT,
  PANEL_INSET,
  PanelSheet,
} from '@/components/PanelSheet/PanelSheet';
import { enableActionsOnReadOnlyWallet } from '@/config/debug';
import { Box, Inline, Text, useColorMode } from '@/design-system';
import { CashIcon } from '@/features/cash/components/CashIcon';
import { CashStatusPanel } from '@/features/cash/components/CashStatusHalfSheet';
import { getIsCashEnabled, useIsCashEnabled } from '@/features/cash/hooks/useIsCashEnabled';
import { useApplePayStore } from '@/features/cash/stores/applePayStore';
import {
  createAddCashEstimateStore,
  getAddCashQuoteState,
  type AddCashQuoteState,
} from '@/features/cash/stores/createAddCashEstimateStore';
import { formatUsd } from '@/features/currency/utils/formatUsd';
import { useCleanup } from '@/hooks/useCleanup';
import usePrevious from '@/hooks/usePrevious';
import * as i18n from '@/languages';
import Navigation from '@/navigation/Navigation';
import { getAccountAddress, useAccountAddress, useIsReadOnlyWallet } from '@/state/wallets/walletsStore';
import { THICK_BORDER_WIDTH } from '@/styles/constants';
import { DEVICE_HEIGHT, DEVICE_WIDTH } from '@/utils/deviceUtils';
import safeAreaInsetValues from '@/utils/safeAreaInsetValues';
import { sanitizeAmount } from '@/worklets/strings';

import { AccountAvatar } from './AccountAvatar';
import { ADD_CASH_MIN_AMOUNT_USD } from './addCashAmountModel';
import { AmountDisplay } from './AmountDisplay';
import { PendingOrderContent } from './PendingOrderContent';
import { useAddCashAmount } from './useAddCashAmount';

type AddCashAmount = ReturnType<typeof useAddCashAmount>;
type AddCashEstimateStore = ReturnType<typeof createAddCashEstimateStore>;

const l = i18n.l.cash.add_cash_screen;

/** The design's 9–17% `CASH_GREEN` tint over black, flattened to the solid color the amount's edge masks need. */
const BACKGROUND_DARK = '#01190B';
const ACTION_BUTTON_HEIGHT = 48;
const ACTION_BUTTON_INSET = 32;
const RECEIVE_ROW_HEIGHT = 28;
const MIN_AMOUNT_LABEL = formatUsd(String(ADD_CASH_MIN_AMOUNT_USD), { decimals: 0 });
const RETRY_HIT_SLOP = { bottom: 12, left: 12, right: 12, top: 12 };
const PILL_FADE_IN = FadeIn.duration(150);
const HALF_SHEET_TOP_RADIUS = 44;
const HALF_SHEET_BOTTOM_RADIUS = ScreenCornerRadius - PANEL_INSET;
const PANEL_LAYOUT = LinearTransition.springify()
  .mass(SPRING_CONFIGS.sheetTransition.mass)
  .damping(SPRING_CONFIGS.sheetTransition.damping)
  .stiffness(SPRING_CONFIGS.sheetTransition.stiffness);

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

const ApplePayButton = requireNativeComponent<ViewProps & { enabled: boolean; onPress: () => void }>('RainbowApplePayButton');

function AddWithApplePayButton({
  amount,
  estimateStore,
  walletAddress,
}: {
  amount: AddCashAmount;
  estimateStore: AddCashEstimateStore;
  walletAddress: string;
}) {
  const isCashEnabled = useIsCashEnabled();
  const isReadOnly = useIsReadOnlyWallet() && !enableActionsOnReadOnlyWallet;
  const idle = useApplePayStore(s => s.payment.status === 'idle');
  const isEnabled = useAddCashQuote(amount, estimateStore).reason === 'ready' && idle && isCashEnabled && !isReadOnly;

  const handlePress = useCallback(() => {
    const input = amount.useAddCashStore.getState().amount;
    if (
      isReadOnly ||
      !getIsCashEnabled() ||
      getAccountAddress() !== walletAddress ||
      getAddCashQuoteState(input, estimateStore.getState()).reason !== 'ready'
    ) {
      return;
    }
    analytics.track(analytics.event.cashAmountEntered, { amount: toAnalyticsAmount(input), entryMode: 'keypad' });
    void useApplePayStore.getState().pay(walletAddress, Number(input).toFixed(2));
  }, [amount.useAddCashStore, estimateStore, isReadOnly, walletAddress]);

  return <ApplePayButton enabled={isEnabled} onPress={handlePress} style={styles.payButton} testID="add-cash-apple-pay-button" />;
}

function Keypad({ walletAddress, backgroundColor, amount }: { walletAddress: string; backgroundColor: string; amount: AddCashAmount }) {
  const estimateStore = useStableValue(() => createAddCashEstimateStore(amount.useAddCashStore, walletAddress));

  useCleanup(() => {
    destroyStore(estimateStore, { clearQueryCache: true });
  }, [estimateStore]);

  return (
    <>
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
        <AddWithApplePayButton amount={amount} estimateStore={estimateStore} walletAddress={walletAddress} />
      </Box>
    </>
  );
}

export const AddCashSheet = memo(function AddCashSheet() {
  const { isDarkMode } = useColorMode();
  const isCashEnabled = useIsCashEnabled();
  const walletAddress = useAccountAddress();
  const amount = useAddCashAmount();
  const payment = useApplePayStore(s => s.payment);
  const previousStatus = usePrevious(payment.status);
  const paymentWallet = useApplePayStore(s => s.walletAddress);
  const canRetry = payment.status === 'failed' && paymentWallet === walletAddress && isCashEnabled;

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const store = useApplePayStore.getState();
    // A purchase that completed while the sheet was closed has already shown its toast.
    if (store.payment.status === 'completed') store.reset();
    else store.resume();
  }, []);

  useEffect(() => {
    if (payment.status === 'completed' && previousStatus === 'pending') Navigation.goBack();
  }, [payment.status, previousStatus]);

  useCleanup(() => useApplePayStore.getState().reset());

  const handleEndStateAction = useCallback(() => {
    if (canRetry && getIsCashEnabled()) useApplePayStore.getState().reset();
    else Navigation.goBack();
  }, [canRetry]);

  if (Platform.OS !== 'ios') return null;

  if (payment.status === 'failed') {
    return (
      <CashStatusPanel
        content={{
          status: 'error',
          title: i18n.t(l.buy_error_title),
          description: i18n.t(payment.reason === 'declined' ? l.payment_rejected : l.buy_error_generic),
          testID: 'add-cash-failed',
          primaryAction: {
            label: i18n.t(canRetry ? l.retry : i18n.l.button.done),
            onPress: handleEndStateAction,
            testID: 'add-cash-failed-action',
          },
        }}
      />
    );
  }

  // The Apple Pay sheet covers the keypad until it closes.
  const isKeypad = payment.status === 'idle' || payment.status === 'authorizing' || payment.status === 'charging';
  const backgroundColor = isDarkMode ? BACKGROUND_DARK : PANEL_BACKGROUND_LIGHT;

  return (
    <PanelSheet
      borderBottomRadius={isKeypad ? ScreenCornerRadius : HALF_SHEET_BOTTOM_RADIUS}
      borderTopRadius={isKeypad ? ScreenCornerRadius : HALF_SHEET_TOP_RADIUS}
      bottomOffset={isKeypad ? 0 : PANEL_INSET}
      height={isKeypad ? DEVICE_HEIGHT : undefined}
      innerBorderWidth={isKeypad ? 0 : undefined}
      layoutAnimation={PANEL_LAYOUT}
      panelStyle={isKeypad ? [styles.panel, { backgroundColor }] : undefined}
      showHandle={!isKeypad}
    >
      {isKeypad ? (
        <>
          <KeypadHandle />
          <AddCashHeader />
          <Keypad amount={amount} key={walletAddress} walletAddress={walletAddress} backgroundColor={backgroundColor} />
        </>
      ) : (
        <PendingOrderContent placedAt={payment.status === 'pending' ? payment.placedAt : 0} showAvatar={paymentWallet === walletAddress} />
      )}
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
  payButton: { height: ACTION_BUTTON_HEIGHT },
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
