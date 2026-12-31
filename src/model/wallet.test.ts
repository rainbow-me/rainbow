import { Wallet } from '@ethersproject/wallet';
import { hdkey } from 'ethereumjs-wallet';
import { beforeEach, expect, test, vi } from 'vitest';

import { DEFAULT_HD_PATH, WalletLibraryType } from '@/features/wallet/core/walletLibrary';
import { hasPreviousTransactions } from '@/features/wallet/data/hasPreviousTransactions';
import { getAllWallets, saveAllWallets, saveKeyForWallet } from '@/features/wallet/data/walletKeychain';
import { EncryptionType, type RainbowWallet } from '@/features/wallet/types';
import { EthereumWalletType } from '@/helpers/walletTypes';
import { deriveAccountFromBluetoothHardwareWallet } from '@/utils/wallet';

import { createWallet } from './wallet';

vi.mock('@/analytics', () => ({ analytics: { track: vi.fn(), event: {} } }));
vi.mock('@/features/hardware-wallet/state/hardwareWalletTxState', () => ({}));
vi.mock('@/features/local-auth/keychain', () => ({ maybeAuthenticateWithPINAndCreateIfNeeded: vi.fn() }));
vi.mock('@/features/local-auth/legacyKeychain', () => ({}));
vi.mock('@/features/wallet/data/enableSolanaAccount', () => ({ setUpSolanaAccounts: vi.fn() }));
vi.mock('@/features/wallet/data/hasPreviousTransactions', () => ({ hasPreviousTransactions: vi.fn() }));
vi.mock('@/features/wallet/data/initializeWalletProfilePreference', () => ({ initializeWalletProfilePreference: vi.fn() }));
vi.mock('@/features/wallet/data/loadWallet', () => ({}));
vi.mock('@/features/wallet/data/walletKeychain', () => ({
  getAllWallets: vi.fn(),
  saveAddress: vi.fn(),
  saveAllWallets: vi.fn(),
  saveKeyForWallet: vi.fn(),
  saveSeedPhrase: vi.fn(),
  setSelectedWallet: vi.fn(),
}));
vi.mock('@/handlers/web3', () => ({ addHexPrefix: (value: string) => `0x${value}` }));
vi.mock('@/helpers/alert', () => ({}));
vi.mock('@/helpers/signingWallet', () => ({ createSignature: vi.fn() }));
vi.mock('@/languages', () => ({}));
vi.mock('@/logger', () => ({
  logger: { debug: vi.fn(), error: vi.fn() },
  RainbowError: class RainbowError extends Error {},
  ensureError: (error: unknown) => error,
}));
vi.mock('@/notifications/settings/initialization', () => ({ initializeNotificationSettingsForAddresses: vi.fn() }));
vi.mock('@/state/wallets/walletsStore', () => ({ getIsDamagedWallet: () => false, setWalletDamaged: vi.fn() }));
vi.mock('@/utils/profileUtils', () => ({ addressHashedColorIndex: () => 0 }));
vi.mock('@/utils/signingUtils', () => ({}));
vi.mock('@/utils/wallet', () => ({ deriveAccountFromBluetoothHardwareWallet: vi.fn() }));

const root = hdkey.fromMasterSeed(Buffer.alloc(32, 1)).derivePath(DEFAULT_HD_PATH);
const accounts = Array.from({ length: 10 }, (_, index) => new Wallet(root.deriveChild(index).getWallet().getPrivateKey()));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAllWallets).mockResolvedValue({ version: 1, wallets: {} });
  vi.mocked(deriveAccountFromBluetoothHardwareWallet).mockImplementation(async (deviceId, index = 0) => ({
    address: accounts[index].address,
    hdnode: null,
    isHDWallet: false,
    root: null,
    type: EthereumWalletType.bluetooth,
    wallet: { address: accounts[index].address, privateKey: `${deviceId}/${index}` },
    walletType: WalletLibraryType.ledger,
  }));
});

test.each([EthereumWalletType.bluetooth, EthereumWalletType.mnemonic])(
  '%s discovery crosses isolated empty accounts and stops after two consecutive empty accounts',
  async type => {
    const fundedIndices = [1, 2, 3, 5, 7];
    vi.mocked(hasPreviousTransactions).mockImplementation(async address =>
      fundedIndices.some(index => accounts[index].address === address)
    );
    const isHardwareWallet = type === EthereumWalletType.bluetooth;

    await expect(
      createWallet({
        seed: 'test-wallet',
        checkedWallet: {
          address: accounts[0].address,
          hdnode: null,
          isHDWallet: !isHardwareWallet,
          root: isHardwareWallet ? null : root,
          type,
          wallet: isHardwareWallet ? { address: accounts[0].address, privateKey: 'test-wallet/0' } : root.deriveChild(0).getWallet(),
          walletType: isHardwareWallet ? WalletLibraryType.ledger : WalletLibraryType.bip39,
        },
      })
    ).resolves.not.toBeNull();

    expect(hasPreviousTransactions).toHaveBeenCalledTimes(9);
    expect(vi.mocked(hasPreviousTransactions).mock.calls.map(([address]) => address)).toEqual(
      accounts.slice(1).map(account => account.address)
    );
    expect(saveAllWallets).toHaveBeenCalledTimes(1);
    const savedWallet = Object.values(vi.mocked(saveAllWallets).mock.calls[0][0])[0];
    expect(savedWallet.addresses.map(account => account.index)).toEqual([0, ...fundedIndices]);
    expect(savedWallet.addresses.map(account => account.address)).toEqual([0, ...fundedIndices].map(index => accounts[index].address));
    expect(vi.mocked(saveKeyForWallet).mock.calls.map(([address]) => address)).toEqual(
      savedWallet.addresses.map(account => account.address)
    );
  }
);

function savedWallet(id: string, type: EthereumWalletType, indices: number[], primary = false): RainbowWallet {
  return {
    addresses: indices.map(index => ({
      address: accounts[index].address,
      avatar: null,
      color: 4,
      image: null,
      index,
      label: `Saved ${index}`,
      visible: true,
    })),
    backedUp: false,
    color: 0,
    encryptionType: EncryptionType.none,
    id,
    imported: true,
    name: id,
    primary,
    type,
  };
}

async function importPhrase(savedWallets: RainbowWallet[], activeIndices: number[]) {
  vi.mocked(getAllWallets).mockResolvedValue({
    version: 1,
    wallets: Object.fromEntries(savedWallets.map(wallet => [wallet.id, wallet])),
  });
  vi.mocked(hasPreviousTransactions).mockImplementation(async address => activeIndices.some(index => accounts[index].address === address));
  await createWallet({
    seed: 'test-wallet',
    checkedWallet: {
      address: accounts[0].address,
      hdnode: null,
      isHDWallet: true,
      root,
      type: EthereumWalletType.mnemonic,
      wallet: root.deriveChild(0).getWallet(),
      walletType: WalletLibraryType.bip39,
    },
  });
  return vi.mocked(saveAllWallets).mock.calls[0][0];
}

test('discovery keeps another wallet when its account is inactive and not imported', async () => {
  const inactive = savedWallet('inactive', EthereumWalletType.privateKey, [2]);
  const wallets = await importPhrase([inactive], [1]);

  expect(wallets.inactive).toEqual(inactive);
  const imported = Object.values(wallets).find(wallet => wallet.type === EthereumWalletType.mnemonic);
  expect(imported?.addresses.map(account => account.index)).toEqual([0, 1]);
});

test('discovery replaces another wallet when its active account is imported', async () => {
  const wallets = await importPhrase([savedWallet('active', EthereumWalletType.privateKey, [2])], [2]);

  expect(wallets.active).toBeUndefined();
  const [imported] = Object.values(wallets);
  expect(imported.addresses[1]).toMatchObject({ address: accounts[2].address, color: 4, index: 2, label: 'Saved 2' });
});

test('importing a saved phrase again keeps it as the primary wallet', async () => {
  const wallets = await importPhrase([savedWallet('same', EthereumWalletType.mnemonic, [0, 1], true)], []);

  expect(Object.keys(wallets)).toEqual(['same']);
  expect(wallets.same.primary).toBe(true);
});
