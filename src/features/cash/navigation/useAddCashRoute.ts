import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';

import { enableActionsOnReadOnlyWallet } from '@/config/debug';
import { watchingAlert } from '@/features/wallet/utils/watchingAlert';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { getIsReadOnlyWallet } from '@/state/wallets/walletsStore';

import { getIsCashEnabled, useIsCashEnabled } from '../hooks/useIsCashEnabled';
import { canMakeApplePayPayments } from '../services/applePay';
import { hasPendingApplePayOrder } from '../stores/applePayStore';

type AddCashRoute = typeof Routes.ADD_CASH_SHEET | typeof Routes.FIAT_ON_RAMP_SHEET;

export function useAddCashRoute() {
  const isCashEnabled = useIsCashEnabled();
  const checkingRef = useRef(false);

  const navigateToAddCash = useCallback((navigate: (route: AddCashRoute) => void = route => Navigation.handleAction(route)) => {
    if (getIsReadOnlyWallet() && !enableActionsOnReadOnlyWallet) {
      watchingAlert();
      return;
    }

    if (Platform.OS === 'ios' && hasPendingApplePayOrder()) {
      navigate(Routes.ADD_CASH_SHEET);
      return;
    }

    if (!getIsCashEnabled()) {
      navigate(Routes.FIAT_ON_RAMP_SHEET);
      return;
    }

    if (checkingRef.current) return;
    checkingRef.current = true;
    void canMakeApplePayPayments()
      .then(supported => {
        navigate(supported && getIsCashEnabled() ? Routes.ADD_CASH_SHEET : Routes.FIAT_ON_RAMP_SHEET);
      })
      .finally(() => {
        checkingRef.current = false;
      });
  }, []);

  return { navigateToAddCash, isCashEnabled };
}
