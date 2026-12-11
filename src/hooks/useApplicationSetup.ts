import { useEffect, useState } from 'react';
import { InteractionManager } from 'react-native';

import { checkIdentifierOnLaunch } from '@/features/backup/backup';
import {
  initListeners as initWalletConnectListeners,
  initWalletConnectPushNotifications,
} from '@/features/wallet-connect/handlers/listeners';
import { time } from '@/framework/core/utils/time';
import { logger, RainbowError } from '@/logger';
import runMigrations from '@/model/migrations';
import { type InitialRoute } from '@/navigation/initialRoute';
import Routes from '@/navigation/routesNames';
import { saveFCMToken } from '@/notifications/tokens';
import { PerformanceReports, PerformanceTracking } from '@/performance/tracking';
import { loadGlobalLateData } from '@/state/settings/loadGlobalLateData';
import { checkKeychainIntegrity, getSelectedWallet, loadWallets } from '@/state/wallets/walletsStore';

/**
 * Selects the initial route on launch.
 */
export function useApplicationSetup(): InitialRoute | null {
  const [initialRoute, setInitialRoute] = useState<InitialRoute | null>(null);

  useEffect(() => {
    void runSetup(setInitialRoute);
  }, []);

  return initialRoute;
}

async function runSetup(setInitialRoute: (route: InitialRoute) => void): Promise<void> {
  try {
    await loadWallets();
    await runMigrations();
  } catch (error) {
    logger.error(new RainbowError('[useApplicationSetup]: Failed to load saved wallets', error));
  }

  const initialRoute = getSelectedWallet() ? Routes.SWIPE_LAYOUT : Routes.WELCOME_SCREEN;
  setInitialRoute(initialRoute);
  PerformanceTracking.addReportParams(PerformanceReports.appStartup, { initialRoute });

  void Promise.all([initWalletConnectListeners(), saveFCMToken()]).then(initWalletConnectPushNotifications);
  requestIdleCallback(() => void loadGlobalLateData());
  if (initialRoute === Routes.SWIPE_LAYOUT) {
    InteractionManager.runAfterInteractions(checkIdentifierOnLaunch);
    setTimeout(checkKeychainIntegrity, time.seconds(2.5));
  }
}
