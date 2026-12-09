import { useCallback } from 'react';

import { enableActionsOnReadOnlyWallet } from '@/config/debug';
import { watchingAlert } from '@/features/wallet/utils/watchingAlert';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { getIsReadOnlyWallet } from '@/state/wallets/walletsStore';

import { useIsCashEnabled } from '../hooks/useIsCashEnabled';

type AddCashRoute = typeof Routes.ADD_CASH_SHEET | typeof Routes.FIAT_ON_RAMP_SHEET;

export function useAddCashRoute() {
  const isCashEnabled = useIsCashEnabled();
  const route: AddCashRoute = isCashEnabled ? Routes.ADD_CASH_SHEET : Routes.FIAT_ON_RAMP_SHEET;
  const navigateToAddCash = useCallback(
    (navigate: (route: AddCashRoute) => void = route => Navigation.handleAction(route)) => {
      if (getIsReadOnlyWallet() && !enableActionsOnReadOnlyWallet) {
        watchingAlert();
        return;
      }

      navigate(route);
    },
    [route]
  );

  return { navigateToAddCash, isCashEnabled };
}
