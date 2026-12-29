import { Platform } from 'react-native';

import { createBaseStore } from '@storesjs/stores';
import { Mutex } from 'async-mutex';

import { fetchAllBackups, getGoogleAccountUserData, isCloudBackupAvailable, syncCloud } from '@/handlers/cloudBackup';
import walletBackupTypes from '@/helpers/walletBackupTypes';
import { logger, RainbowError } from '@/logger';
import { getWallets } from '@/state/wallets/walletsStore';

import { parseTimestampFromFilename, type BackupFile, type CloudBackups } from '../backupFile';

const mutex = new Mutex();

export enum CloudBackupState {
  Initializing = 'initializing',
  Syncing = 'syncing',
  Fetching = 'fetching',
  FailedToInitialize = 'failed_to_initialize',
  Ready = 'ready',
  NotAvailable = 'not_available',
  InProgress = 'in_progress',
  Error = 'error',
  Success = 'success',
}

const DEFAULT_TIMEOUT = 10_000;
const MAX_RETRIES = 3;

export const oneWeekInMs = 7 * 24 * 60 * 60 * 1000;

export const LoadingStates = [CloudBackupState.Initializing, CloudBackupState.Syncing, CloudBackupState.Fetching];

/** A failed listing doesn't block a new backup on Android, where starting one signs in to Google first if needed. */
export const canStartCloudBackup = (status: CloudBackupState) =>
  status === CloudBackupState.Ready ||
  status === CloudBackupState.NotAvailable ||
  (Platform.OS === 'android' && status === CloudBackupState.FailedToInitialize);

interface BackupsStore {
  timesPromptedForBackup: number;
  setTimesPromptedForBackup: (timesPromptedForBackup: number) => void;

  lastBackupPromptAt: number | undefined;
  setLastBackupPromptAt: (lastBackupPromptAt: number | undefined) => void;

  storedPassword: string;
  setStoredPassword: (storedPassword: string) => void;

  backupProvider: string | undefined;
  setBackupProvider: (backupProvider: string | undefined) => void;

  status: CloudBackupState;
  setStatus: (status: CloudBackupState) => void;

  backups: CloudBackups;
  setBackups: (backups: CloudBackups) => void;

  mostRecentBackup: BackupFile | undefined;
  setMostRecentBackup: (backup: BackupFile | undefined) => void;

  password: string;
  setPassword: (password: string) => void;

  syncAndFetchBackups: (
    retryOnFailure?: boolean,
    retryCount?: number
  ) => Promise<{
    success: boolean;
    retry?: boolean;
  }>;
}

// On Android, a rejected native call carries the Java exception class as the error's `name`.
const NETWORK_ERROR_NAME = /^(java\.io|java\.net|javax\.net\.ssl)\./;

const isNetworkError = (error: unknown) => error instanceof Error && NETWORK_ERROR_NAME.test(error.name);

const returnEarlyIfLockedStates = [CloudBackupState.Syncing, CloudBackupState.Fetching];

const hasManuallyBackedUpWallet = () => {
  const wallets = getWallets();
  if (!wallets) return false;
  return Object.values(wallets).some(wallet => wallet.backupType === walletBackupTypes.manual);
};

const getMostRecentCloudBackup = (backups: BackupFile[]) => {
  const cloudBackups = backups.sort((a, b) => {
    return parseTimestampFromFilename(b.name) - parseTimestampFromFilename(a.name);
  });

  return cloudBackups.reduce<BackupFile>((prev, current) => {
    if (!current) {
      return prev;
    }

    if (!prev) {
      return current;
    }

    const prevTimestamp = new Date(prev.lastModified).getTime();
    const currentTimestamp = new Date(current.lastModified).getTime();
    if (currentTimestamp > prevTimestamp) {
      return current;
    }

    return prev;
  }, cloudBackups[0]);
};

export const backupsStore = createBaseStore<BackupsStore>(
  (set, get) => ({
    timesPromptedForBackup: 0,
    setTimesPromptedForBackup: timesPromptedForBackup => set({ timesPromptedForBackup }),

    lastBackupPromptAt: undefined,
    setLastBackupPromptAt: lastBackupPromptAt => set({ lastBackupPromptAt }),
    storedPassword: '',
    setStoredPassword: storedPassword => set({ storedPassword }),

    backupProvider: undefined,
    setBackupProvider: provider => set({ backupProvider: provider }),

    status: CloudBackupState.Initializing,
    setStatus: status => set({ status }),

    backups: { files: [] },
    setBackups: backups => set({ backups }),

    mostRecentBackup: undefined,
    setMostRecentBackup: backup => set({ mostRecentBackup: backup }),

    password: '',
    setPassword: password => set({ password }),

    syncAndFetchBackups: async (retryOnFailure = true, retryCount = 0) => {
      const { status } = get();
      let failedOnNetwork = false;

      const timeoutPromise = new Promise<{ success: boolean; retry?: boolean }>(resolve => {
        setTimeout(() => {
          resolve({ success: false, retry: retryOnFailure });
        }, DEFAULT_TIMEOUT);
      });

      const syncAndPullFiles = async (): Promise<{ success: boolean; retry?: boolean }> => {
        try {
          const isAvailable = await isCloudBackupAvailable();
          if (!isAvailable) {
            logger.debug('[backupsStore]: Cloud backup is not available');
            set({ backupProvider: undefined, status: CloudBackupState.NotAvailable, backups: { files: [] }, mostRecentBackup: undefined });
            return {
              success: false,
              retry: false,
            };
          }

          if (Platform.OS === 'android') {
            const gdata = await getGoogleAccountUserData(true);
            if (!gdata) {
              logger.debug('[backupsStore]: Google account is not available');
              set({
                backupProvider: undefined,
                status: CloudBackupState.NotAvailable,
                backups: { files: [] },
                mostRecentBackup: undefined,
              });
              return {
                success: false,
                retry: false,
              };
            }
          }

          set({ status: CloudBackupState.Syncing });
          logger.debug('[backupsStore]: Syncing with cloud');
          await syncCloud();

          set({ status: CloudBackupState.Fetching });
          logger.debug('[backupsStore]: Fetching backups');
          const backups = await fetchAllBackups();

          set({ backups });

          // if the user has any cloud backups, set the provider to cloud
          if (backups.files.length > 0) {
            set({
              backupProvider: walletBackupTypes.cloud,
              mostRecentBackup: getMostRecentCloudBackup(backups.files),
            });
          } else if (hasManuallyBackedUpWallet()) {
            set({ backupProvider: walletBackupTypes.manual });
          } else {
            set({ backupProvider: undefined });
          }

          logger.debug(`[backupsStore]: Retrieved ${backups.files.length} backup files`);

          set({ status: CloudBackupState.Ready });
          return {
            success: true,
            retry: false,
          };
        } catch (e) {
          failedOnNetwork = isNetworkError(e);
          if (failedOnNetwork) {
            // Being offline is expected, so leave a breadcrumb instead of reporting an error
            logger.info('[backupsStore]: Failed to fetch all backups because of a network error');
          } else {
            logger.error(new RainbowError('[backupsStore]: Failed to fetch all backups'), {
              error: e,
            });
          }
          set({ status: CloudBackupState.FailedToInitialize });

          // See https://developers.google.com/android/reference/com/google/android/gms/auth/api/signin/GoogleSignInStatusCodes#public-static-final-int-sign_in_cancelled
          const stringifiedError = JSON.stringify(e);
          if (stringifiedError.includes('12501')) {
            logger.warn('[backupsStore]: Google sign in / oauth cancelled');
            return {
              success: false,
              retry: false,
            };
          }
        }

        return {
          success: false,
          retry: retryOnFailure,
        };
      };

      if (mutex.isLocked() || returnEarlyIfLockedStates.includes(status)) {
        logger.debug('[backupsStore]: Mutex is locked or returnEarlyIfLockedStates includes status', {
          status,
        });
        return {
          success: false,
          retry: false,
        };
      }

      const releaser = await mutex.acquire();
      logger.debug('[backupsStore]: Acquired mutex');
      const { success, retry } = await Promise.race([syncAndPullFiles(), timeoutPromise]);
      releaser();
      logger.debug('[backupsStore]: Released mutex');
      if (retry && retryCount < MAX_RETRIES) {
        logger.debug(`[backupsStore]: Retrying sync and fetch backups attempt: ${retryCount + 1}`);
        return get().syncAndFetchBackups(retryOnFailure, retryCount + 1);
      }

      if (retry && retryCount >= MAX_RETRIES && !failedOnNetwork) {
        logger.error(new RainbowError('[backupsStore]: Max retry attempts reached. Sync failed.'));
      }

      return { success, retry };
    },
  }),
  {
    storageKey: 'backups',
    version: 0,
    partialize: state => ({
      lastBackupPromptAt: state.lastBackupPromptAt,
      timesPromptedForBackup: state.timesPromptedForBackup,
    }),
  }
);
