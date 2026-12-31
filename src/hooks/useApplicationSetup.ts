import { useEffect, useState } from 'react';
import { InteractionManager } from 'react-native';

import { checkIdentifierOnLaunch } from '@/features/backup/backup';
import {
  initListeners as initWalletConnectListeners,
  initWalletConnectPushNotifications,
} from '@/features/wallet-connect/handlers/listeners';
import { loadAddress } from '@/features/wallet/data/walletKeychain';
import { type InitialRoute } from '@/navigation/initialRoute';
import Routes from '@/navigation/routesNames';
import { saveFCMToken } from '@/notifications/tokens';
import { PerformanceReports, PerformanceTracking } from '@/performance/tracking';
import { initializeWallet } from '@/state/wallets/initializeWallet';

export function useApplicationSetup() {
  const [initialRoute, setInitialRoute] = useState<InitialRoute | null>(null);

  useEffect(() => {
    runSetup(setInitialRoute);
  }, [setInitialRoute]);

  return initialRoute;
}

async function runSetup(setInitialRoute: (route: InitialRoute) => void): Promise<void> {
  const address = await loadAddress();

  Promise.all([initWalletConnectListeners(), saveFCMToken({ waitForAPNs: true })]).then(() => {
    initWalletConnectPushNotifications();
  });

  if (address) {
    void initializeWallet({ shouldRunMigrations: true });
    InteractionManager.runAfterInteractions(checkIdentifierOnLaunch);
  }

  const initialRoute = address ? Routes.SWIPE_LAYOUT : Routes.WELCOME_SCREEN;

  setInitialRoute(initialRoute);
  PerformanceTracking.addReportParams(PerformanceReports.appStartup, { initialRoute });
}
