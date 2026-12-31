import { Platform } from 'react-native';

import { checkNotifications, type PermissionStatus } from 'react-native-permissions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '@/logger';
import { legacy } from '@/storage/legacy';

import { getFCMToken, saveFCMToken } from './tokens';

const CACHED_FCM_TOKEN = 'cached-fcm-token';
const NEW_FCM_TOKEN = 'new-fcm-token';
const MISSING_APNS_ERROR = Object.assign(new Error('No APNS token specified before fetching FCM Token'), { code: 'messaging/unknown' });
const UNREGISTERED_ERROR = Object.assign(new Error('You must be registered for remote messages'), { code: 'messaging/unregistered' });

const { sdk } = vi.hoisted(() => ({ sdk: { getAPNSToken: vi.fn(), getToken: vi.fn() } }));

vi.mock('@react-native-firebase/messaging', () => ({ default: () => sdk }));

vi.mock('react-native-permissions', () => ({
  RESULTS: { DENIED: 'denied', GRANTED: 'granted', LIMITED: 'limited' },
  checkNotifications: vi.fn(),
}));

vi.mock('@/logger', () => ({
  logger: { debug: vi.fn(), error: vi.fn(), warn: vi.fn() },
  RainbowError: class RainbowError extends Error {},
}));

let apnsToken: string | null;

describe('saveFCMToken', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    legacy.clear();

    apnsToken = null;
    setPermission('granted');
    sdk.getAPNSToken.mockImplementation(async () => apnsToken);
    sdk.getToken.mockImplementation(async () => {
      if (Platform.OS === 'ios' && !apnsToken) throw MISSING_APNS_ERROR;
      return NEW_FCM_TOKEN;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('serves overlapping callers from one wait when the APNs token arrives late', async () => {
    const first = saveFCMToken({ waitForAPNs: true });
    await vi.advanceTimersByTimeAsync(100);
    const second = saveFCMToken({ waitForAPNs: true });
    await vi.advanceTimersByTimeAsync(300);
    apnsToken = 'apns-token';
    await vi.advanceTimersByTimeAsync(100);

    await expect(Promise.all([first, second])).resolves.toEqual([NEW_FCM_TOKEN, NEW_FCM_TOKEN]);
    expect(sdk.getAPNSToken).toHaveBeenCalledTimes(3);
    await expect(getFCMToken()).resolves.toBe(NEW_FCM_TOKEN);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('waits for device registration', async () => {
    sdk.getAPNSToken.mockRejectedValueOnce(UNREGISTERED_ERROR);
    const result = saveFCMToken({ waitForAPNs: true });
    await vi.advanceTimersByTimeAsync(100);
    apnsToken = 'apns-token';
    await vi.advanceTimersByTimeAsync(150);

    await expect(result).resolves.toBe(NEW_FCM_TOKEN);
  });

  it('reports the SDK failure once and keeps the cached token when the APNs token never arrives', async () => {
    legacy.set(['rainbowFcmToken'], { data: CACHED_FCM_TOKEN });
    const onSettled = vi.fn();
    const result = saveFCMToken({ waitForAPNs: true }).finally(onSettled);

    await vi.advanceTimersByTimeAsync(2_999);
    expect(onSettled).not.toHaveBeenCalled();
    expect(sdk.getToken).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(onSettled).toHaveBeenCalledOnce();
    await expect(result).resolves.toBeNull();
    expect(sdk.getToken).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('[notifications]: saveFCMToken failed', { error: MISSING_APNS_ERROR });
    await expect(getFCMToken()).resolves.toBe(CACHED_FCM_TOKEN);

    const retry = saveFCMToken({ waitForAPNs: true });
    await vi.advanceTimersByTimeAsync(100);
    apnsToken = 'apns-token';
    await vi.advanceTimersByTimeAsync(150);
    await expect(retry).resolves.toBe(NEW_FCM_TOKEN);
  });

  it('fails immediately without the option, even while a startup wait is in flight', async () => {
    const startup = saveFCMToken({ waitForAPNs: true });
    await vi.advanceTimersByTimeAsync(100);
    const onSettled = vi.fn();
    void saveFCMToken().then(onSettled);
    await vi.advanceTimersByTimeAsync(0);

    expect(onSettled).toHaveBeenCalledExactlyOnceWith(null);
    expect(sdk.getAPNSToken).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('[notifications]: saveFCMToken failed', { error: MISSING_APNS_ERROR });

    apnsToken = 'apns-token';
    await vi.advanceTimersByTimeAsync(150);
    await expect(startup).resolves.toBe(NEW_FCM_TOKEN);
  });

  it('does not fetch when permission is revoked during the wait', async () => {
    const result = saveFCMToken({ waitForAPNs: true });
    await vi.advanceTimersByTimeAsync(100);
    setPermission('blocked');
    apnsToken = 'apns-token';
    await vi.advanceTimersByTimeAsync(150);

    await expect(result).resolves.toBeNull();
    expect(sdk.getToken).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('reports an unexpected APNs error without waiting and recovers on the next call', async () => {
    const unexpectedError = new Error('unexpected');
    sdk.getAPNSToken.mockRejectedValueOnce(unexpectedError);

    const result = saveFCMToken({ waitForAPNs: true });
    await vi.advanceTimersByTimeAsync(0);

    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('[notifications]: saveFCMToken failed', { error: unexpectedError });
    await expect(result).resolves.toBeNull();
    expect(sdk.getToken).not.toHaveBeenCalled();

    apnsToken = 'apns-token';
    await expect(saveFCMToken({ waitForAPNs: true })).resolves.toBe(NEW_FCM_TOKEN);
  });

  it.each([
    { os: 'ios', apns: 'apns-token' },
    { os: 'android', apns: null },
  ] as const)('fetches without delay on $os when nothing is pending', async ({ os, apns }) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    apnsToken = apns;
    const onSettled = vi.fn();
    void saveFCMToken({ waitForAPNs: true }).then(onSettled);
    await vi.advanceTimersByTimeAsync(0);

    expect(onSettled).toHaveBeenCalledExactlyOnceWith(NEW_FCM_TOKEN);
  });

  it('does not touch the SDK when permission is denied', async () => {
    setPermission('denied');

    await expect(saveFCMToken({ waitForAPNs: true })).resolves.toBeNull();
    expect(sdk.getAPNSToken).not.toHaveBeenCalled();
    expect(sdk.getToken).not.toHaveBeenCalled();
  });
});

function setPermission(status: PermissionStatus) {
  vi.mocked(checkNotifications).mockResolvedValue({ status, settings: {} });
}
