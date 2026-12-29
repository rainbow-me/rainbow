import { act } from 'react';
import { Platform } from 'react-native';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { fetchAllBackups, getGoogleAccountUserData } from '@/handlers/cloudBackup';

import { executeFnIfCloudBackupAvailable } from '../../backup';
import { backupsStore, CloudBackupState } from '../../stores/backupsStore';
import { CloudBackupOptionRow } from './CloudBackupOptionRow';

const { createBackup, row } = vi.hoisted(() => ({
  createBackup: vi.fn(),
  row: { current: undefined as { disabled?: boolean; onPress: () => void } | undefined },
}));

vi.mock('./BackupOptionRow', () => ({
  BackupOptionRow: (props: { disabled?: boolean; onPress: () => void }) => {
    row.current = props;
    return null;
  },
}));
vi.mock('../../hooks/useCreateBackup', () => ({ useCreateBackup: () => createBackup }));
vi.mock('@/analytics', () => ({ analytics: {} }));
vi.mock('@/assets/WalletsAndBackup.png', () => ({ default: 1 }));
vi.mock('@/components/alerts', () => ({ Alert: vi.fn() }));
vi.mock('@/design-system', () => ({ Text: () => null }));
vi.mock('@/features/config/stores/remoteConfig', () => ({ getRemoteConfig: vi.fn() }));
vi.mock('@/features/local-auth/keychain', () => ({}));
vi.mock('@/features/local-auth/legacyKeychain', () => ({}));
vi.mock('@/handlers/aesEncryption', () => ({ default: class {} }));
vi.mock('@/helpers/alert', () => ({ WrappedAlert: { alert: vi.fn() } }));
vi.mock('@/model/mmkv', () => ({ clearAllStorages: vi.fn() }));
vi.mock('@/model/wallet', () => ({ createWallet: vi.fn() }));
vi.mock('@/navigation/Navigation', () => ({ default: {}, useNavigation: () => ({ goBack: vi.fn(), navigate: vi.fn() }) }));
vi.mock('@/state/wallets/walletsStore', () => ({ getWallets: () => null, useSelectedWallet: () => ({ id: 'wallet' }) }));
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

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const ROOT_TAG = 101;
const originalOS = Platform.OS;

beforeEach(() => {
  createBackup.mockReset();
  backupsStore.setState(backupsStore.getInitialState());
});

afterEach(() => {
  act(() => renderer.unmountComponentAtNode(ROOT_TAG));
  Platform.OS = originalOS;
});

function render(): void {
  act(() => {
    renderer.render(<CloudBackupOptionRow />, ROOT_TAG, undefined, undefined);
  });
}

it('can still start a cloud backup on Android after a failed restore', async () => {
  Platform.OS = 'android';
  // Signed out until login
  vi.mocked(getGoogleAccountUserData).mockResolvedValueOnce(undefined).mockResolvedValue({ name: 'Test' });
  vi.mocked(fetchAllBackups).mockRejectedValue(Object.assign(new Error('failed'), { name: 'java.net.UnknownHostException' }));
  await executeFnIfCloudBackupAvailable({ fn: vi.fn(), isRestore: true, logout: true });
  expect(backupsStore.getState().status).toBe(CloudBackupState.FailedToInitialize);

  render();
  expect(row.current?.disabled).toBe(false);

  await act(async () => row.current?.onPress());
  await vi.waitFor(() => expect(createBackup).toHaveBeenCalledExactlyOnceWith({ walletId: 'wallet' }));
  expect(backupsStore.getState().status).toBe(CloudBackupState.Ready);
});

it('stays disabled on iOS when loading the backups failed', () => {
  Platform.OS = 'ios';
  backupsStore.getState().setStatus(CloudBackupState.FailedToInitialize);

  render();
  expect(row.current?.disabled).toBe(true);
});
