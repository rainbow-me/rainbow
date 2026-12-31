import { Children, isValidElement, type ReactNode } from 'react';

import { beforeEach, expect, test, vi } from 'vitest';

import { RestoreCloudStep } from '@/features/backup/components/RestoreCloudStep';
import { getAllWallets, saveAllWallets, setSelectedWallet } from '@/features/wallet/data/walletKeychain';
import { EncryptionType, type RainbowWallet } from '@/features/wallet/types';
import { EthereumWalletType } from '@/helpers/walletTypes';

import { updateWalletsBackedUpState } from './updateWalletsBackedUpState';
import { getWallets, loadWallets, setWalletBackedUp, useWalletsStore } from './walletsStore';

vi.mock('@/features/ens/data/stores/imageStore', () => ({}));
vi.mock('@/features/ens/data/useEnsNameStore', () => ({ useEnsNameStore: { getState: () => ({ load: async () => null }) } }));
vi.mock('@/features/local-auth/keychain', () => ({}));
vi.mock('@/features/wallet/data/walletKeychain', () => ({
  getAllWallets: vi.fn(),
  getSelectedWallet: vi.fn(),
  loadAddress: vi.fn(),
  saveAddress: vi.fn(),
  saveAllWallets: vi.fn(),
  setSelectedWallet: vi.fn(),
}));
vi.mock('@/features/wallet/utils/watchingAlert', () => ({}));
vi.mock('@/handlers/web3', () => ({ ensureValidHex: (address: string) => address, isValidHex: Boolean }));
vi.mock('@/helpers/emojiHandler', () => ({}));
vi.mock('@/logger', () => ({ logger: { debug: vi.fn() } }));

vi.mock('@/state/wallets/initializeWallet', () => ({ initializeWallet: vi.fn() }));

vi.mock('@/utils/profileUtils', () => ({ addressHashedEmoji: vi.fn() }));

const { restore, defer, navigate } = vi.hoisted(() => ({
  restore: vi.fn(),
  defer: vi.fn<(task: () => Promise<void>) => void>(),
  navigate: vi.fn(),
}));
vi.mock('react', async importOriginal => ({
  ...(await importOriginal<typeof import('react')>()),
  useCallback: (callback: unknown) => callback,
  useState: () => [true, vi.fn()],
  useEffect: vi.fn(),
  useRef: () => ({}),
}));
vi.mock('react-native', () => ({ Platform: { OS: 'android' }, InteractionManager: { runAfterInteractions: defer } }));
vi.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { selectedBackup: { name: 'rainbow.me/wallet-backups/backup_1700000000000.json' } } }),
}));
vi.mock('@/assets/WalletsAndBackup.png', () => ({ default: 1 }));
vi.mock('@/components/buttons', () => ({ RainbowButton: 'button' }));
vi.mock('@/components/buttons/rainbow-button/RainbowButtonTypes', () => ({ RainbowButtonTypes: {} }));
vi.mock('@/components/fields', () => ({ PasswordField: 'input' }));
vi.mock('@/components/images', () => ({ ImgixImage: 'img' }));
vi.mock('@/components/text', () => ({ Text: 'text' }));
vi.mock('@/design-system', () => ({ Box: 'box', Inset: 'inset', Stack: 'stack' }));
vi.mock('@/design-system/utils/opacity', () => ({}));
vi.mock('@/features/backup/backup', () => ({ restoreCloudBackup: restore, RestoreCloudBackupResultStates: { success: 'ok' } }));
vi.mock('@/features/backup/stores/backupsStore', () => ({
  backupsStore: Object.assign(() => 'test', {
    getState: () => ({ storedPassword: 'test', setPassword: vi.fn(), setStoredPassword: vi.fn() }),
  }),
}));
vi.mock('@/framework/ui/styled-thing', () => ({ default: () => ({ attrs: () => () => 'div' }) }));
vi.mock('@/handlers/cloudBackup', () => ({}));
vi.mock('@/helpers/alert', () => ({ WrappedAlert: { alert: vi.fn() } }));
vi.mock('@/hooks/useDimensions', () => ({ default: () => ({ width: 300, height: 800 }) }));
vi.mock('@/languages', () => ({ t: () => '', l: { loading: {}, back_up: { cloud: { password: {} }, restore_cloud: {} } } }));
vi.mock('@/navigation/config', () => ({ sharedCoolModalTopOffset: 12 }));
vi.mock('@/navigation/Navigation', () => ({ useNavigation: () => ({ canGoBack: () => false }), default: { handleAction: navigate } }));
vi.mock('@/navigation/onboardingNavigation', () => ({ navigateAfterOnboarding: vi.fn() }));
vi.mock('@/state/walletLoading/walletLoading', () => ({ walletLoadingStore: Object.assign(() => null, { setState: vi.fn() }) }));
vi.mock('@/styles', () => ({ padding: { object: () => ({}) } }));
vi.mock('@/theme/ThemeContext', () => ({ useTheme: () => ({}) }));
vi.mock('@/utils/platform', () => ({ cloudPlatform: 'drive' }));

function findSubmit(children: ReactNode): (() => Promise<void>) | undefined {
  for (const child of Children.toArray(children)) {
    if (!isValidElement<{ children?: ReactNode; onPress?: () => Promise<void> }>(child)) continue;
    if (child.type === 'button') return child.props.onPress;
    const submit = findSubmit(child.props.children);
    if (submit) return submit;
  }
}

async function submitRestore(wallets: Record<string, RainbowWallet>, beforeUpdate?: () => void) {
  restore.mockImplementationOnce(async () => {
    vi.mocked(getAllWallets).mockResolvedValue({ version: 1, wallets });
    await loadWallets();
    return 'ok';
  });
  const submit = findSubmit(RestoreCloudStep());
  if (!submit) throw new Error('Missing restore button');
  await submit();
  expect(navigate).toHaveBeenCalled();
  expect(saveAllWallets).not.toHaveBeenCalled();
  expect(defer).toHaveBeenCalledTimes(1);
  beforeUpdate?.();
  await defer.mock.calls[0][0]();
}

beforeEach(() => {
  vi.clearAllMocks();
  useWalletsStore.setState({ wallets: {}, selected: null });
});

function wallet(id: string, address: string): RainbowWallet {
  return {
    id,
    addresses: [{ address, visible: true, index: 0, label: '', color: 0, avatar: null }],
    color: 0,
    encryptionType: EncryptionType.keychain,
    imported: true,
    name: id,
    primary: false,
    type: EthereumWalletType.mnemonic,
  };
}

test('cloud restore keeps previous backup details and marks only new wallets with the restored file', async () => {
  const cloud = wallet('cloud', '0x0000000000000000000000000000000000000011');
  const manual = wallet('manual', '0x0000000000000000000000000000000000000022');
  const restored = wallet('restored', '0x0000000000000000000000000000000000000033');
  const prevWalletsState = {
    cloud: {
      ...cloud,
      name: 'Previous name',
      backedUp: true,
      backupType: 'cloud',
      backupFile: 'backup_1600000000.json',
      backupDate: 1600000001,
    },
    manual: { ...manual, backedUp: true, backupType: 'manual', backupDate: 1650000000 },
  };
  vi.mocked(getAllWallets).mockResolvedValue({ version: 1, wallets: { cloud, manual, restored } });

  const filename = 'backup_1700000000.json';
  await updateWalletsBackedUpState({ filename, prevWalletsState });

  const expected = {
    cloud: { ...prevWalletsState.cloud, name: cloud.name },
    manual: prevWalletsState.manual,
    restored: { ...restored, backedUp: true, backupType: 'cloud', backupFile: filename, backupDate: 1700000000 },
  };
  expect(getWallets()).toEqual(expected);
  expect(saveAllWallets).toHaveBeenLastCalledWith(expected);
  expect(setSelectedWallet).toHaveBeenLastCalledWith(expected.cloud);
});

test('restore preserves single-wallet backups that have not been saved to the keychain', async () => {
  const cloud = wallet('cloud', '0x0000000000000000000000000000000000000011');
  const manual = wallet('manual', '0x0000000000000000000000000000000000000022');
  const stale = { ...cloud, backedUp: true, backupType: 'cloud', backupFile: 'backup_1600000000000.json', backupDate: 1600000000000 };
  useWalletsStore.setState({ wallets: { cloud: stale, manual } });
  setWalletBackedUp(cloud.id, 'cloud', 'backup_1720000000000.json');
  setWalletBackedUp(manual.id, 'manual');
  const expected = structuredClone(getWallets());
  vi.mocked(getAllWallets).mockResolvedValue({ version: 1, wallets: { cloud: stale, manual } });

  const restored = wallet('restored', '0x0000000000000000000000000000000000000033');
  await submitRestore({ cloud: { ...cloud, name: 'Re-imported' }, manual, restored });
  expected.restored = {
    ...restored,
    backedUp: true,
    backupType: 'cloud',
    backupFile: 'backup_1700000000000.json',
    backupDate: 1700000000000,
  };

  expect(getWallets()).toEqual(expected);
  expect(saveAllWallets).toHaveBeenLastCalledWith(expected);
  expect(setSelectedWallet).toHaveBeenLastCalledWith({ ...expected.cloud, name: 'Re-imported' });
});

test('restore loads existing wallets before import and selects a new first wallet with its backup details', async () => {
  const cloud = {
    ...wallet('cloud', '0x0000000000000000000000000000000000000011'),
    backedUp: true,
    backupType: 'cloud',
    backupFile: 'backup_1600000000.json',
    backupDate: 1600000000,
  };
  const unbacked = { ...wallet('unbacked', '0x0000000000000000000000000000000000000022'), backedUp: false };
  const restored = wallet('restored', '0x0000000000000000000000000000000000000033');
  vi.mocked(getAllWallets).mockResolvedValue({ version: 1, wallets: { cloud, unbacked } });
  await submitRestore({ restored, cloud, unbacked }, () => setWalletBackedUp(unbacked.id, 'cloud', 'backup_1650000000000.json'));
  const filename = 'backup_1700000000000.json';
  const selected = { ...restored, backedUp: true, backupType: 'cloud', backupFile: filename, backupDate: 1700000000000 };
  const expected = {
    cloud,
    unbacked: { ...unbacked, backedUp: true, backupType: 'cloud', backupFile: 'backup_1650000000000.json', backupDate: 1650000000000 },
    restored: selected,
  };
  expect(getWallets()).toEqual(expected);
  expect(saveAllWallets).toHaveBeenLastCalledWith(expected);
  expect(setSelectedWallet).toHaveBeenLastCalledWith(selected);
});

test('restore does not save a wallet list when the post-restore read fails', async () => {
  vi.mocked(getAllWallets).mockResolvedValue(null);
  await updateWalletsBackedUpState({ filename: 'backup_1700000000.json' });
  expect(saveAllWallets).not.toHaveBeenCalled();
  expect(setSelectedWallet).not.toHaveBeenCalled();
});
