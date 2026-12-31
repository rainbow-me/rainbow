import { Platform } from 'react-native';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { fetchAllBackups } from '@/handlers/cloudBackup';
import { logger } from '@/logger';

import { backupsStore, CloudBackupState } from './backupsStore';

vi.mock('@/handlers/cloudBackup', () => ({
  fetchAllBackups: vi.fn(),
  getGoogleAccountUserData: vi.fn(() => Promise.resolve({ name: 'Test' })),
  isCloudBackupAvailable: vi.fn(() => true),
  syncCloud: vi.fn(() => true),
}));

vi.mock('@/state/wallets/walletsStore', () => ({ getWallets: () => null }));

const ATTEMPTS = 4;
const savedBackup = {
  isDirectory: false,
  isFile: true,
  lastModified: '2026-01-01T00:00:00.000Z',
  name: 'backup_1767225600000.json',
  path: '',
  size: 1,
  uri: '',
};

// The shape React Native gives a promise that Android rejected with an exception
const androidError = (name: string) => Object.assign(new Error('failed'), { code: 'EUNSPECIFIED', name });

const originalOS = Platform.OS;

describe('syncAndFetchBackups', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Platform.OS = 'android';
    backupsStore.setState({ ...backupsStore.getInitialState(), status: CloudBackupState.Initializing });
    vi.mocked(fetchAllBackups).mockReset();
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    Platform.OS = originalOS;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  test.each([
    'java.net.UnknownHostException',
    'java.net.SocketTimeoutException',
    'java.io.IOException',
    'javax.net.ssl.SSLHandshakeException',
  ])('retries %s and fails without reporting an error', async name => {
    vi.mocked(fetchAllBackups).mockRejectedValue(androidError(name));

    await expect(backupsStore.getState().syncAndFetchBackups()).resolves.toMatchObject({ success: false });

    expect(fetchAllBackups).toHaveBeenCalledTimes(ATTEMPTS);
    expect(backupsStore.getState().status).toBe(CloudBackupState.FailedToInitialize);
    expect(logger.error).not.toHaveBeenCalled();
  });

  test.each(['com.google.api.client.googleapis.json.GoogleJsonResponseException', 'java.lang.NullPointerException', 'Error'])(
    'still reports %s',
    async name => {
      vi.mocked(fetchAllBackups).mockRejectedValue(androidError(name));

      await backupsStore.getState().syncAndFetchBackups();

      expect(backupsStore.getState().status).toBe(CloudBackupState.FailedToInitialize);
      expect(logger.error).toHaveBeenCalled();
    }
  );

  test('keeps the known backups when a later listing fails, and recovers on retry', async () => {
    const files = [savedBackup];
    vi.mocked(fetchAllBackups).mockResolvedValue({ files });
    await backupsStore.getState().syncAndFetchBackups();

    vi.mocked(fetchAllBackups).mockRejectedValue(androidError('java.net.UnknownHostException'));
    await backupsStore.getState().syncAndFetchBackups();

    expect(backupsStore.getState()).toMatchObject({
      backupProvider: 'cloud',
      backups: { files },
      mostRecentBackup: savedBackup,
      status: CloudBackupState.FailedToInitialize,
    });

    vi.mocked(fetchAllBackups).mockResolvedValue({ files });
    await expect(backupsStore.getState().syncAndFetchBackups()).resolves.toMatchObject({ success: true });
    expect(backupsStore.getState().status).toBe(CloudBackupState.Ready);
  });
});
