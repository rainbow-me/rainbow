import { Platform } from 'react-native';

import messaging from '@react-native-firebase/messaging';

import { getLocal, saveLocal } from '@/handlers/localstorage/common';
import { logger } from '@/logger';
import { getNotificationPermissionStatus, isNotificationPermissionGranted } from '@/notifications/permissionStatus';
import { delay } from '@/utils/delay';

const RAINBOW_FCM_TOKEN_KEY = 'rainbowFcmToken';

const APNS_RECHECK_INTERVAL_MS = 250;
const APNS_MAX_RECHECKS = 12;

let pendingApnsReadiness: Promise<{ waited: boolean }> | null = null;

export const registerTokenRefreshListener = () =>
  messaging().onTokenRefresh(fcmToken => {
    saveLocal(RAINBOW_FCM_TOKEN_KEY, { data: fcmToken });
  });

export const saveFCMToken = async ({ waitForAPNs = false }: { waitForAPNs?: boolean } = {}): Promise<string | null> => {
  try {
    let permissionStatus = await getNotificationPermissionStatus();
    if (!isNotificationPermissionGranted(permissionStatus)) {
      // Expected state for users who declined permission prompt or have not yet been prompted.
      return null;
    }

    if (waitForAPNs && Platform.OS === 'ios') {
      const { waited } = await waitForApnsReadiness();
      if (waited) {
        permissionStatus = await getNotificationPermissionStatus();
        if (!isNotificationPermissionGranted(permissionStatus)) return null;
      }
    }

    // Also runs when the APNs wait times out, so that the SDK reports why no token is available.
    const fcmToken = await messaging().getToken();
    if (!fcmToken) {
      logger.warn('[notifications]: messaging().getToken() returned empty despite granted permission', {
        permissionStatus,
      });
      return null;
    }
    saveLocal(RAINBOW_FCM_TOKEN_KEY, { data: fcmToken });
    return fcmToken;
  } catch (error) {
    logger.warn('[notifications]: saveFCMToken failed', { error });
    return null;
  }
};

export async function getFCMToken(): Promise<string | null> {
  const fcmTokenLocal = await getLocal(RAINBOW_FCM_TOKEN_KEY);
  const token = fcmTokenLocal?.data || null;

  if (!token) {
    logger.debug('[notifications]: getFCMToken No FCM token found');
  }

  return token;
}

/**
 * iOS delivers the APNs token asynchronously after launch, and Firebase rejects `getToken()` until it arrives.
 */
function waitForApnsReadiness(): Promise<{ waited: boolean }> {
  pendingApnsReadiness ??= pollApnsReadiness().finally(() => {
    pendingApnsReadiness = null;
  });
  return pendingApnsReadiness;
}

async function pollApnsReadiness(): Promise<{ waited: boolean }> {
  if (await hasApnsToken()) return { waited: false };

  for (let recheck = 0; recheck < APNS_MAX_RECHECKS; recheck++) {
    await delay(APNS_RECHECK_INTERVAL_MS);
    if (await hasApnsToken()) break;
  }
  return { waited: true };
}

async function hasApnsToken(): Promise<boolean> {
  try {
    return Boolean(await messaging().getAPNSToken());
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'messaging/unregistered') return false;
    throw error;
  }
}
