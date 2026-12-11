import * as Sentry from '@sentry/react-native';
import { useListen } from '@storesjs/stores';

import { analytics } from '@/analytics';
import { useWalletsStore } from '@/state/wallets/walletsStore';

import { getWalletContext } from './getWalletContext';
import { getDeviceId } from './utils';

/**
 * Identifies the current account at launch and whenever its address changes.
 */
export function useWalletTelemetry(): void {
  useListen(
    useWalletsStore,
    s => s.accountAddress,
    (address, previousAddress, get) => {
      if (!address && !previousAddress) return;

      const context = getWalletContext(address, get().getSelectedWallet()?.type);
      analytics.setWalletContext(context);
      analytics.identify();
      Sentry.setUser({ id: getDeviceId(), ...context });
    },
    { fireImmediately: true }
  );
}
