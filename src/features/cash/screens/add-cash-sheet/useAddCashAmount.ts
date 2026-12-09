import { useCallback } from 'react';

import { createBaseStore, useStableValue, type Store } from '@storesjs/stores';
import { runOnJS, useSharedValue } from 'react-native-reanimated';

import type { NumberPadProps } from '@/components/number-pad/NumberPad';
import { useShakeAnimation } from '@/hooks/useShakeAnimation';

import {
  ADD_CASH_AMOUNT_FIELD_ID,
  ADD_CASH_DEFAULT_VALUE,
  createCashAmountField,
  isValidCashAmountChange,
  type CashFieldId,
} from './addCashAmountModel';

export type AddCashStoreState = {
  amount: string;
  setAmount: (amount: string) => void;
};

/** Owns the Add Cash amount and keypad rejection feedback. */
export function useAddCashAmount() {
  const [shakeOffset, shake] = useShakeAnimation(10);

  const fields = useSharedValue(createCashAmountField());
  const activeFieldId = useSharedValue<CashFieldId>(ADD_CASH_AMOUNT_FIELD_ID);
  const displayedAmount = useSharedValue(ADD_CASH_DEFAULT_VALUE);

  const addCashStore = useStableValue(createAddCashStore);
  const { setAmount } = addCashStore.getState();

  const onValueChange = useCallback(
    (_fieldId: CashFieldId, newValue: string | number) => {
      'worklet';
      const nextAmount = String(newValue);
      displayedAmount.value = nextAmount;
      runOnJS(setAmount)(nextAmount);
    },
    [displayedAmount, setAmount]
  );

  const onBeforeChange = useCallback<NonNullable<NumberPadProps<CashFieldId>['onBeforeChange']>>(
    (_fieldId, currentValue, newValue, key) => {
      'worklet';
      return { isValid: isValidCashAmountChange(currentValue, newValue, key) };
    },
    []
  );

  const onInputRejected = useCallback(() => {
    'worklet';
    shake('notificationWarning');
  }, [shake]);

  return {
    activeFieldId,
    displayedAmount,
    fields,
    onBeforeChange,
    onInputRejected,
    onValueChange,
    shakeOffset,
    useAddCashStore: addCashStore,
  };
}

function createAddCashStore(): Store<AddCashStoreState> {
  return createBaseStore(set => ({
    amount: ADD_CASH_DEFAULT_VALUE,
    setAmount: amount => set(state => (state.amount === amount ? state : { amount })),
  }));
}
