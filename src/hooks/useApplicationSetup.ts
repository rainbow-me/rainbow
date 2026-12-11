import { useEffect, useState } from 'react';
import { InteractionManager } from 'react-native';

import { normalizeAddress } from '@/features/address/core/address';
import { checkIdentifierOnLaunch } from '@/features/backup/backup';
import {
  initListeners as initWalletConnectListeners,
  initWalletConnectPushNotifications,
} from '@/features/wallet-connect/handlers/listeners';
import { loadAddress } from '@/features/wallet/data/walletKeychain';
import { time } from '@/framework/core/utils/time';
import { logger, RainbowError } from '@/logger';
import runMigrations from '@/model/migrations';
import { type InitialRoute } from '@/navigation/initialRoute';
import Routes from '@/navigation/routesNames';
import { saveFCMToken } from '@/notifications/tokens';
import { PerformanceReports, PerformanceTracking } from '@/performance/tracking';
import { loadGlobalLateData } from '@/state/settings/loadGlobalLateData';
import { checkKeychainIntegrity, loadWallets } from '@/state/wallets/walletsStore';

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
  const savedAddress = await loadAddress();
  const publicAddress = savedAddress ? normalizeAddress(savedAddress) : null;

  const walletLoad = loadWallets(publicAddress);
  const initialAddress = publicAddress ?? (await walletLoad);
  const initialRoute = initialAddress ? Routes.SWIPE_LAYOUT : Routes.WELCOME_SCREEN;

  setInitialRoute(initialRoute);
  PerformanceTracking.addReportParams(PerformanceReports.appStartup, { initialRoute });

  void Promise.all([initWalletConnectListeners(), saveFCMToken()]).then(initWalletConnectPushNotifications);
  if (initialAddress) InteractionManager.runAfterInteractions(checkIdentifierOnLaunch);

  await walletLoad;

  try {
    await runMigrations();
  } catch (error) {
    logger.error(new RainbowError('[useApplicationSetup]: Failed to run wallet migrations', error));
  }

  requestIdleCallback(() => void loadGlobalLateData());
  if (initialAddress) setTimeout(checkKeychainIntegrity, time.seconds(2.5));
}
