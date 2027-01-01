import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as kc from '@/features/local-auth/keychain';
import { addressKey, allWalletsKey } from '@/features/local-auth/keychainConstants';
import * as legacyKeychain from '@/features/local-auth/legacyKeychain';
import { EncryptionType, type AllRainbowWallets } from '@/features/wallet/types';
import { EthereumWalletType } from '@/helpers/walletTypes';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';

import {
  checkWalletsDamagedState,
  getAllWallets,
  getPrivateKey,
  getSeedPhrase,
  loadAddress,
  migrateWalletSecrets,
  saveAllWallets,
  saveKeyForWallet,
} from './walletKeychain';

vi.mock('@/features/local-auth/keychain', () => ({
  ErrorType: {
    Unknown: 0,
    UserCanceled: -1,
    NotAuthenticated: -2,
    Unavailable: -3,
  },
  has: vi.fn(),
  getObject: vi.fn(),
  isPasscodeAuthAvailable: vi.fn(),
  maybeAuthenticateWithPIN: vi.fn().mockResolvedValue(undefined),
  publicAccessControlOptions: { accessible: 'public' },
  setObject: vi.fn(),
}));

vi.mock('@/features/local-auth/legacyKeychain', () => ({
  loadString: vi.fn(),
  publicAccessControlOptions: { accessible: 'public' },
  saveString: vi.fn(),
}));

vi.mock('@/navigation/Navigation', () => ({
  default: { getActiveRouteName: vi.fn(), handleAction: vi.fn() },
}));

vi.mock('@/navigation/routesNames', () => ({
  default: { ENABLE_SOLANA_SHEET: 'EnableSolanaSheet', WALLET_ERROR_SHEET: 'WalletErrorSheet', WALLET_SCREEN: 'WalletScreen' },
}));

vi.mock('@/utils/wallet', () => ({
  deriveAccountFromMnemonic: vi.fn(),
}));

const ADDRESS = '0x0000000000000000000000000000000000000001';
const WALLETS: AllRainbowWallets = {
  wallet_1: {
    addresses: [
      {
        address: ADDRESS,
        avatar: null,
        color: 0,
        index: 0,
        label: 'Main',
        visible: true,
      },
    ],
    color: 0,
    encryptionType: EncryptionType.keychain,
    id: 'wallet_1',
    imported: false,
    name: 'Wallet',
    primary: true,
    type: EthereumWalletType.mnemonic,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('walletKeychain', () => {
  it('stores the complete wallets record with its schema version', async () => {
    await saveAllWallets(WALLETS);

    expect(kc.setObject).toHaveBeenCalledWith(
      allWalletsKey,
      {
        version: 1,
        wallets: WALLETS,
      },
      kc.publicAccessControlOptions
    );
  });

  it('loads the complete wallets record', async () => {
    const storedWallets = { version: 1, wallets: WALLETS };
    vi.mocked(kc.getObject).mockResolvedValue({ value: storedWallets, error: undefined });

    await expect(getAllWallets()).resolves.toEqual(storedWallets);
  });

  it('returns only string account addresses from legacy storage', async () => {
    vi.mocked(legacyKeychain.loadString).mockResolvedValueOnce(ADDRESS).mockResolvedValueOnce(kc.ErrorType.UserCanceled);

    await expect(loadAddress()).resolves.toBe(ADDRESS);
    await expect(loadAddress()).resolves.toBeNull();
    expect(legacyKeychain.loadString).toHaveBeenCalledWith(addressKey);
  });

  it('preserves keychain cancellation when loading a private key', async () => {
    vi.mocked(kc.getObject).mockResolvedValue({ value: undefined, error: kc.ErrorType.UserCanceled });

    await expect(getPrivateKey(ADDRESS)).resolves.toBe(kc.ErrorType.UserCanceled);
  });

  it.each([kc.ErrorType.NotAuthenticated, kc.ErrorType.Unavailable])(
    'leaves recovery phrase error %s to the Enable Solana sheet but opens the wallet error sheet elsewhere',
    async error => {
      vi.mocked(kc.getObject).mockResolvedValue({ value: undefined, error });

      vi.mocked(Navigation.getActiveRouteName).mockReturnValue(Routes.ENABLE_SOLANA_SHEET);
      await expect(getSeedPhrase('wallet_1')).resolves.toBeNull();
      expect(Navigation.handleAction).not.toHaveBeenCalled();

      vi.mocked(Navigation.getActiveRouteName).mockReturnValue(Routes.WALLET_SCREEN);
      await expect(getSeedPhrase('wallet_1')).resolves.toBeNull();
      expect(Navigation.handleAction).toHaveBeenCalledExactlyOnceWith(Routes.WALLET_ERROR_SHEET);
    }
  );

  it.each([kc.ErrorType.UserCanceled, kc.ErrorType.NotAuthenticated])(
    'does not complete legacy migration after keychain error %s',
    async error => {
      vi.mocked(legacyKeychain.loadString).mockResolvedValue(error);

      await expect(migrateWalletSecrets()).resolves.toBeNull();
      expect(legacyKeychain.saveString).not.toHaveBeenCalled();
    }
  );

  it('rejects a malformed hardware wallet key before writing it', async () => {
    await expect(saveKeyForWallet(ADDRESS, 'not-a-hardware-key', true)).rejects.toThrow('Invalid hardware wallet key');
    expect(kc.setObject).not.toHaveBeenCalled();
  });

  it('marks an iOS wallet as damaged when its keychain key cannot be checked', async () => {
    vi.mocked(kc.isPasscodeAuthAvailable).mockResolvedValue(true);
    vi.mocked(kc.has).mockRejectedValue(new Error('Keychain unavailable'));

    await expect(checkWalletsDamagedState(WALLETS)).resolves.toEqual(new Map([['wallet_1', true]]));
  });
});
