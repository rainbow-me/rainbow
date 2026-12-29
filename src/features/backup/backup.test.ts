import { Platform } from 'react-native';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { fetchAllBackups, getGoogleAccountUserData } from '@/handlers/cloudBackup';
import { logger } from '@/logger';

import { executeFnIfCloudBackupAvailable } from './backup';
import { type BackupFile, type CloudBackups } from './backupFile';
import { backupsStore, CloudBackupState } from './stores/backupsStore';

vi.mock('@/analytics', () => ({ analytics: {} }));
vi.mock('@/components/alerts', () => ({ Alert: vi.fn() }));
vi.mock('@/features/config/stores/remoteConfig', () => ({ getRemoteConfig: vi.fn() }));
vi.mock('@/features/local-auth/keychain', () => ({}));
vi.mock('@/features/local-auth/legacyKeychain', () => ({}));
vi.mock('@/handlers/aesEncryption', () => ({ default: class {} }));
vi.mock('@/helpers/alert', () => ({ WrappedAlert: { alert: vi.fn() } }));
vi.mock('@/model/mmkv', () => ({ clearAllStorages: vi.fn() }));
vi.mock('@/model/wallet', () => ({ createWallet: vi.fn() }));
vi.mock('@/navigation/Navigation', () => ({ default: {} }));
vi.mock('@/state/wallets/walletsStore', () => ({ getWallets: () => null }));
vi.mock('@/utils/openInBrowser', () => ({ openInBrowser: vi.fn() }));

vi.mock('@/handlers/cloudBackup', () => ({
  CLOUD_BACKUP_ERRORS: {},
  fetchAllBackups: vi.fn(),
  getGoogleAccountUserData: vi.fn(),
  isCloudBackupAvailable: vi.fn(() => true),
  login: vi.fn(),
  logoutFromGoogleDrive: vi.fn(),
  syncCloud: vi.fn(() => true),
}));

const files: BackupFile[] = [
  {
    isDirectory: false,
    isFile: true,
    lastModified: '2026-01-01T00:00:00.000Z',
    name: 'backup_1767225600000.json',
    path: '',
    size: 1,
    uri: '',
  },
];
const account = { name: 'Test' };
const networkError = () => Object.assign(new Error('failed'), { name: 'java.net.UnknownHostException' });

const originalOS = Platform.OS;

describe('executeFnIfCloudBackupAvailable', () => {
  // The status the restore sheet opens with
  let statusWhenOpened: CloudBackupState | undefined;
  const fn = () => {
    statusWhenOpened = backupsStore.getState().status;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    Platform.OS = 'android';
    statusWhenOpened = undefined;
    backupsStore.setState({ ...backupsStore.getInitialState(), status: CloudBackupState.NotAvailable });
    vi.mocked(fetchAllBackups).mockReset();
    // Signed out until login
    vi.mocked(getGoogleAccountUserData).mockReset().mockResolvedValueOnce(undefined).mockResolvedValue(account);
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    Platform.OS = originalOS;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  test('restore opens in the failed state when the listing fails, and a retry shows the backups', async () => {
    vi.mocked(fetchAllBackups).mockRejectedValue(networkError());
    await executeFnIfCloudBackupAvailable({ fn, isRestore: true, logout: true });
    expect(statusWhenOpened).toBe(CloudBackupState.FailedToInitialize);

    vi.mocked(fetchAllBackups).mockResolvedValue({ files });
    await backupsStore.getState().syncAndFetchBackups();
    expect(backupsStore.getState()).toMatchObject({ backups: { files }, status: CloudBackupState.Ready });
  });

  test.each([
    ['no backups', []],
    ['backups', files],
  ])('restore opens as ready when the listing succeeds with %s', async (_, listed) => {
    vi.mocked(fetchAllBackups).mockResolvedValue({ files: listed });
    await executeFnIfCloudBackupAvailable({ fn, isRestore: true, logout: true });

    expect(statusWhenOpened).toBe(CloudBackupState.Ready);
    expect(backupsStore.getState().backups.files).toEqual(listed);
  });

  test('restore opens while a slow listing is still loading, then shows its result', async () => {
    let finishListing: (backups: CloudBackups) => void = () => undefined;
    vi.mocked(fetchAllBackups).mockReturnValue(new Promise(resolve => (finishListing = resolve)));

    const opened = executeFnIfCloudBackupAvailable({ fn, isRestore: true, logout: true });
    await vi.advanceTimersByTimeAsync(10_000);
    await opened;
    expect(statusWhenOpened).toBe(CloudBackupState.Fetching);

    finishListing({ files });
    await vi.advanceTimersByTimeAsync(0);
    expect(backupsStore.getState()).toMatchObject({ backups: { files }, status: CloudBackupState.Ready });
  });

  test('restore opens in the failed state when the listing never ran', async () => {
    // Signed in, but without the Drive permission the listing needs
    vi.mocked(getGoogleAccountUserData).mockImplementation(checkPermissions => Promise.resolve(checkPermissions ? undefined : account));
    await executeFnIfCloudBackupAvailable({ fn, isRestore: true, logout: true });

    expect(fetchAllBackups).not.toHaveBeenCalled();
    expect(statusWhenOpened).toBe(CloudBackupState.FailedToInitialize);
  });

  test('starting a backup still becomes ready after a failed listing', async () => {
    vi.mocked(fetchAllBackups).mockRejectedValue(networkError());
    await executeFnIfCloudBackupAvailable({ fn, logout: true });

    expect(statusWhenOpened).toBe(CloudBackupState.Ready);
  });

  test('restore on iOS is ready without listing first', async () => {
    Platform.OS = 'ios';
    await executeFnIfCloudBackupAvailable({ fn, isRestore: true, logout: true });

    expect(fetchAllBackups).not.toHaveBeenCalled();
    expect(statusWhenOpened).toBe(CloudBackupState.Ready);
  });
});
