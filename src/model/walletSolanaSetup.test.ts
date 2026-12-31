import { Wallet } from '@ethersproject/wallet';
import { mnemonicToSeedSync } from 'bip39';
import * as nativeKeychain from 'react-native-keychain';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as kc from '@/features/local-auth/keychain';
import { deriveSolanaAccountNode } from '@/features/solana/core/derivation';
import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { createAccountInExistingWallet } from '@/features/wallet/data/createAccountInExistingWallet';
import { enableSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { hasPreviousTransactions } from '@/features/wallet/data/hasPreviousTransactions';
import { readSolanaKey, SolanaAuthenticationCancelled } from '@/features/wallet/data/solanaKeychain';
import { getSolanaAccount, useAccountMetadataStore } from '@/features/wallet/data/stores/accountMetadataStore';
import { cleanUpWalletKeys, getAllWallets, getPrivateKey, getSeedPhrase } from '@/features/wallet/data/walletKeychain';
import { type RainbowWallet } from '@/features/wallet/types';
import { getAuthTimelock } from '@/handlers/localstorage/globalSettings';
import { WrappedAlert as Alert } from '@/helpers/alert';
import { EthereumWalletType } from '@/helpers/walletTypes';
import { logger } from '@/logger';
import Navigation from '@/navigation/Navigation';
import { loadWallets, useWalletsStore } from '@/state/wallets/walletsStore';

import { createWallet } from './wallet';

// The wallet, keychain and store code under test is real. Only the native keychain, network and navigation are replaced.
const native = vi.hoisted(() => ({ entries: new Map<string, string>(), platform: { OS: 'ios' } }));

vi.mock('react-native', () => ({
  Platform: native.platform,
  NativeModules: {
    Aes: {
      pbkdf2: async (password: string, salt: string) => `${password}:${salt}`,
      encrypt: async (text: string, key: string) => Buffer.from(JSON.stringify([key, text])).toString('base64'),
      decrypt: async (cipher: string, key: string) => {
        const [usedKey, text] = JSON.parse(Buffer.from(cipher, 'base64').toString());
        if (usedKey !== key) throw new Error('Wrong key');
        return text;
      },
    },
    RNBip39: { mnemonicToSeed: async ({ mnemonic }: { mnemonic: string }) => mnemonicToSeedSync(mnemonic).toString('base64') },
  },
}));
vi.mock('react-native-keychain', () => ({
  ACCESS_CONTROL: { USER_PRESENCE: 'presence', BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE: 'biometry' },
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device' },
  STORAGE_TYPE: { AES_GCM_NO_AUTH: 'aes', RSA: 'rsa' },
  getInternetCredentials: vi.fn(),
  hasInternetCredentials: vi.fn(),
  isPasscodeAuthAvailable: vi.fn(),
  resetInternetCredentials: vi.fn(),
  setInternetCredentials: vi.fn(),
}));
vi.mock('react-native-device-info', () => ({ default: { isEmulator: async () => false } }));
vi.mock('react-native-dotenv', () => ({ LOG_DEBUG: '', LOG_LEVEL: 'debug', RAINBOW_MASTER_KEY: 'master' }));
vi.mock('@sentry/react-native', () => ({ captureMessage: vi.fn() }));
vi.mock('@/analytics', () => ({ analytics: { track: vi.fn(), event: {} } }));
vi.mock('@/features/ens/data/stores/imageStore', () => ({ useEnsImageStore: { getState: () => ({ load: async () => null }) } }));
vi.mock('@/features/ens/data/useEnsNameStore', () => ({ useEnsNameStore: { getState: () => ({ load: async () => null }) } }));
vi.mock('@/features/hardware-wallet/state/hardwareWalletTxState', () => ({}));
vi.mock('@/features/hardware-wallet/utils/ledger', () => ({}));
vi.mock('@/features/solana/hooks/useIsSolanaEnabled', () => ({ useIsSolanaEnabled: { getState: vi.fn() } }));
vi.mock('@/features/wallet/data/hasPreviousTransactions', () => ({ hasPreviousTransactions: vi.fn() }));
vi.mock('@/features/wallet/data/initializeWalletProfilePreference', () => ({ initializeWalletProfilePreference: vi.fn() }));
vi.mock('@/features/wallet/data/loadWallet', () => ({}));
vi.mock('@/features/wallet/utils/watchingAlert', () => ({}));
vi.mock('@/handlers/localstorage/globalSettings', () => ({ getAuthTimelock: vi.fn() }));
vi.mock('@/helpers/alert', () => ({ WrappedAlert: { alert: vi.fn() } }));
vi.mock('@/helpers/signingWallet', () => ({ createSignature: vi.fn() }));
vi.mock('@/navigation/Navigation', () => ({ default: { handleAction: vi.fn() } }));
vi.mock('@/notifications/settings/initialization', () => ({ initializeNotificationSettingsForAddresses: vi.fn() }));
vi.mock('@/theme/ThemeContext', () => ({ useTheme: vi.fn() }));

const PHRASE = 'test test test test test test test test test test test junk';
const PIN = '4821';
const NEW_PIN = '9035';
const SOLANA_KEY_SUFFIX = '_rainbowSolanaPrivateKey';
const evmAddress = (index: number, phrase = PHRASE) => Wallet.fromMnemonic(phrase, `m/44'/60'/0'/0/${index}`).address;
const solanaAddress = (index: number, phrase = PHRASE) => deriveSolanaAccountNode(mnemonicToSeedSync(phrase), index).address;
const storedSolanaKeys = () => [...native.entries.keys()].filter(key => key.endsWith(SOLANA_KEY_SUFFIX)).sort();
const solanaWrites = () =>
  vi.mocked(nativeKeychain.setInternetCredentials).mock.calls.filter(([server]) => String(server).endsWith(SOLANA_KEY_SUFFIX));

async function savedWallets(): Promise<RainbowWallet[]> {
  return Object.values((await getAllWallets())?.wallets ?? {});
}

async function importWallet(): Promise<RainbowWallet> {
  await createWallet({ seed: PHRASE });
  await loadWallets();
  const [wallet] = await savedWallets();
  return wallet;
}

async function importWithAndroidPin(pin = PIN) {
  native.platform.OS = 'android';
  vi.mocked(nativeKeychain.isPasscodeAuthAvailable).mockResolvedValue(false);
  await kc.savePIN(pin);
  await createWallet({ seed: PHRASE, userPin: pin });
  await loadWallets();
  return { userPin: await kc.getExistingPIN() };
}

function enterPinWhenAsked(pin: string) {
  vi.mocked(Navigation.handleAction).mockImplementation((...[, params]) => (params as { onSuccess: (pin: string) => void }).onSuccess(pin));
}

/** Removing the last wallet deletes the saved PIN and wallet list, but not the private entries encrypted with that PIN. */
async function removeLastWallet() {
  await cleanUpWalletKeys();
  await kc.set('rainbowOldSeedPhraseMigratedKey', 'true');
  useWalletsStore.setState({ wallets: {}, selected: null });
  expect(await kc.getExistingPIN()).toBeUndefined();
  expect(storedSolanaKeys()).toHaveLength(1);
}

function failSolanaWritesOnce(error: Error, address?: string) {
  let failed = false;
  vi.mocked(nativeKeychain.setInternetCredentials).mockImplementation(async (server, _username, password) => {
    if (!failed && server.endsWith(SOLANA_KEY_SUFFIX) && (!address || server.startsWith(address))) {
      failed = true;
      throw error;
    }
    native.entries.set(server, password);
    return { service: server, storage: 'test' } as never;
  });
}

beforeEach(async () => {
  vi.clearAllMocks();
  native.platform.OS = 'ios';
  native.entries.clear();
  vi.mocked(nativeKeychain.getInternetCredentials).mockImplementation(async server => {
    const password = native.entries.get(server);
    return password === undefined ? false : ({ username: server, password } as never);
  });
  vi.mocked(nativeKeychain.hasInternetCredentials).mockImplementation(async options =>
    native.entries.has(typeof options === 'string' ? options : (options.server as string))
  );
  vi.mocked(nativeKeychain.setInternetCredentials).mockImplementation(async (server, _username, password) => {
    native.entries.set(server, password);
    return { service: server, storage: 'test' } as never;
  });
  vi.mocked(nativeKeychain.resetInternetCredentials).mockImplementation(async options => {
    native.entries.delete(options.server as string);
  });
  vi.mocked(nativeKeychain.isPasscodeAuthAvailable).mockResolvedValue(true);
  vi.mocked(getAuthTimelock).mockResolvedValue(null);
  vi.mocked(Navigation.handleAction).mockReset();
  vi.mocked(useIsSolanaEnabled.getState).mockReturnValue(true);
  vi.mocked(hasPreviousTransactions).mockResolvedValue(false);
  useAccountMetadataStore.setState({ accounts: {} });
  useWalletsStore.setState({ wallets: {}, selected: null, walletReady: true });
  // Public entries are also cached in MMKV, so clear them through the real wrapper.
  await kc.set('rainbowAllWalletsKey', JSON.stringify({ version: 1, wallets: {} }));
  await kc.set('rainbowOldSeedPhraseMigratedKey', 'true');
});

describe('automatic Solana setup', () => {
  it('pairs a newly created wallet with a key derived from its own recovery phrase', async () => {
    const created = await createWallet();
    const [wallet] = await savedWallets();
    const phrase = (await getSeedPhrase(wallet.id))?.seedphrase ?? '';

    expect(getSolanaAccount(wallet.id, 0)).toEqual({
      walletId: wallet.id,
      index: 0,
      sourceEvmAddress: created?.address,
      namespace: 'solana',
      address: solanaAddress(0, phrase),
      version: 1,
    });
    expect(await readSolanaKey(solanaAddress(0, phrase))).toEqual(deriveSolanaAccountNode(mnemonicToSeedSync(phrase), 0).privateKey);
  });

  it('pairs every account found while importing a recovery phrase', async () => {
    const active = [evmAddress(1), evmAddress(2)];
    vi.mocked(hasPreviousTransactions).mockImplementation(async address => active.includes(address));
    const wallet = await importWallet();

    expect(wallet.addresses.map(({ index }) => index)).toEqual([0, 1, 2]);
    for (const { address, index } of wallet.addresses) {
      expect(getSolanaAccount(wallet.id, index)).toMatchObject({ address: solanaAddress(index), sourceEvmAddress: address });
    }
    expect(storedSolanaKeys()).toHaveLength(3);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('pairs each added account at its own index without another unlock', async () => {
    const wallet = await importWallet();
    vi.mocked(nativeKeychain.getInternetCredentials).mockClear();

    await createAccountInExistingWallet({ id: wallet.id, name: 'Second', color: 1 });
    const seedReads = vi
      .mocked(nativeKeychain.getInternetCredentials)
      .mock.calls.filter(([server]) => String(server).endsWith('_rainbowSeedPhrase'));
    expect(seedReads).toHaveLength(1);

    await createAccountInExistingWallet({ id: wallet.id, name: 'Third', color: 2 });
    for (const index of [0, 1, 2]) {
      expect(getSolanaAccount(wallet.id, index)).toMatchObject({ address: solanaAddress(index), sourceEvmAddress: evmAddress(index) });
    }
    expect(new Set(storedSolanaKeys()).size).toBe(3);
  });

  it.each(['storage failure', 'cancellation'])('keeps the imported EVM wallet and retries Solana after a %s', async reason => {
    failSolanaWritesOnce(new Error(reason === 'cancellation' ? 'User canceled the operation.' : 'Keychain write failed'));
    const created = await createWallet({ seed: PHRASE });
    const [wallet] = await savedWallets();

    expect(created?.address).toBe(evmAddress(0));
    expect(wallet.addresses.map(({ address }) => address)).toEqual([evmAddress(0)]);
    expect((await getSeedPhrase(wallet.id))?.seedphrase).toBe(PHRASE);
    expect(await getPrivateKey(evmAddress(0))).toMatchObject({ address: evmAddress(0) });
    expect(getSolanaAccount(wallet.id, 0)).toBeUndefined();
    expect(storedSolanaKeys()).toEqual([]);
    expect(Alert.alert).toHaveBeenCalledExactlyOnceWith("Solana isn't set up yet", expect.any(String));

    await loadWallets();
    expect((await enableSolanaAccount()).address).toBe(solanaAddress(0));
    expect(getSolanaAccount(wallet.id, 0)?.address).toBe(solanaAddress(0));
  });

  it('keeps an added EVM account when its Solana key cannot be saved, and earlier pairs stay intact', async () => {
    const wallet = await importWallet();
    failSolanaWritesOnce(new Error('Keychain write failed'));
    await createAccountInExistingWallet({ id: wallet.id, name: 'Second', color: 1 });

    const [saved] = await savedWallets();
    expect(saved.addresses.map(({ address }) => address)).toEqual([evmAddress(0), evmAddress(1)]);
    expect(getSolanaAccount(wallet.id, 0)?.address).toBe(solanaAddress(0));
    expect(getSolanaAccount(wallet.id, 1)).toBeUndefined();

    expect(await enableSolanaAccount()).toMatchObject({ index: 1, address: solanaAddress(1) });
  });

  it('pairs the remaining accounts and tells the user once when one of several fails', async () => {
    const active = [evmAddress(1), evmAddress(2)];
    vi.mocked(hasPreviousTransactions).mockImplementation(async address => active.includes(address));
    failSolanaWritesOnce(new Error('Keychain write failed'), solanaAddress(1));
    const wallet = await importWallet();

    expect(wallet.addresses.map(({ index }) => index)).toEqual([0, 1, 2]);
    expect([0, 1, 2].map(index => getSolanaAccount(wallet.id, index)?.address)).toEqual([solanaAddress(0), undefined, solanaAddress(2)]);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it('does not add an account or a Solana key when unlocking the recovery phrase is cancelled', async () => {
    const wallet = await importWallet();
    const before = storedSolanaKeys();
    vi.mocked(nativeKeychain.getInternetCredentials).mockRejectedValue(new Error('User canceled the operation.'));

    await expect(createAccountInExistingWallet({ id: wallet.id, name: 'Second', color: 1 })).rejects.toThrow('No account generated');
    expect(useWalletsStore.getState().wallets[wallet.id].addresses).toHaveLength(1);
    expect(storedSolanaKeys()).toEqual(before);
    expect(getSolanaAccount(wallet.id, 1)).toBeUndefined();
  });

  it('saves the same key again without duplicating it when the same phrase is imported again', async () => {
    const first = await importWallet();
    const accounts = useAccountMetadataStore.getState().accounts;
    const key = native.entries.get(`${solanaAddress(0)}${SOLANA_KEY_SUFFIX}`);
    const second = await importWallet();

    expect(second.id).toBe(first.id);
    expect(useAccountMetadataStore.getState().accounts).toEqual(accounts);
    expect(native.entries.get(`${solanaAddress(0)}${SOLANA_KEY_SUFFIX}`)).toBe(key);
    expect(storedSolanaKeys()).toHaveLength(1);
    expect(solanaWrites()).toHaveLength(2);
  });

  it('replaces a key encrypted with a removed Android PIN when the phrase is imported again with a new PIN', async () => {
    await importWithAndroidPin();
    await removeLastWallet();
    await importWithAndroidPin(NEW_PIN);

    const [wallet] = await savedWallets();
    expect(getSolanaAccount(wallet.id, 0)?.address).toBe(solanaAddress(0));
    enterPinWhenAsked(NEW_PIN);
    expect(await readSolanaKey(solanaAddress(0))).toEqual(deriveSolanaAccountNode(mnemonicToSeedSync(PHRASE), 0).privateKey);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('reports a failed replacement on import and on retry, then recovers', async () => {
    await importWithAndroidPin();
    await removeLastWallet();
    failSolanaWritesOnce(new Error('Keychain write failed'));
    await importWithAndroidPin(NEW_PIN);

    const [wallet] = await savedWallets();
    expect(wallet.addresses.map(({ address }) => address)).toEqual([evmAddress(0)]);
    expect(getSolanaAccount(wallet.id, 0)).toBeUndefined();
    expect(Alert.alert).toHaveBeenCalledExactlyOnceWith("Solana isn't set up yet", expect.any(String));

    enterPinWhenAsked(NEW_PIN);
    failSolanaWritesOnce(new Error('Keychain write failed'));
    await expect(enableSolanaAccount()).rejects.toThrow('Keychain write failed');
    expect(getSolanaAccount(wallet.id, 0)).toBeUndefined();

    expect((await enableSolanaAccount()).address).toBe(solanaAddress(0));
    expect(await readSolanaKey(solanaAddress(0))).toEqual(deriveSolanaAccountNode(mnemonicToSeedSync(PHRASE), 0).privateKey);
  });

  it('saves a missing key again when only the account record survived', async () => {
    await importWallet();
    native.entries.delete(`${solanaAddress(0)}${SOLANA_KEY_SUFFIX}`);
    await importWallet();
    expect(await readSolanaKey(solanaAddress(0))).toEqual(deriveSolanaAccountNode(mnemonicToSeedSync(PHRASE), 0).privateKey);
  });

  it.each([
    ['private key', EthereumWalletType.privateKey, Wallet.fromMnemonic(PHRASE).privateKey],
    ['watched address', EthereumWalletType.readOnly, evmAddress(0)],
  ])('leaves a %s without Solana', async (_name, type, seed) => {
    const error = vi.spyOn(logger, 'error');
    await createWallet({ seed });
    expect((await savedWallets())[0].type).toBe(type);
    expect(useAccountMetadataStore.getState().accounts).toEqual({});
    expect(storedSolanaKeys()).toEqual([]);
    expect(error).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('changes nothing for new, imported or added accounts while the flag is off', async () => {
    vi.mocked(useIsSolanaEnabled.getState).mockReturnValue(false);
    const wallet = await importWallet();
    await createAccountInExistingWallet({ id: wallet.id, name: 'Second', color: 1 });
    await createWallet();

    expect((await savedWallets()).map(({ addresses }) => addresses.length)).toEqual([2, 1]);
    expect(useAccountMetadataStore.getState().accounts).toEqual({});
    expect(storedSolanaKeys()).toEqual([]);
  });

  it('leaves cloud restore as it was', async () => {
    const restored = await createWallet({ seed: PHRASE, isRestoring: true, overwrite: true });
    expect(restored?.address).toBe(evmAddress(0));
    expect((await savedWallets())[0].addresses).toHaveLength(1);
    expect(useAccountMetadataStore.getState().accounts).toEqual({});
    expect(storedSolanaKeys()).toEqual([]);
  });

  describe('when the user retries', () => {
    const failUnlock = (error: Error) =>
      vi.mocked(nativeKeychain.getInternetCredentials).mockImplementation(async server => {
        if (server.endsWith('_rainbowSeedPhrase')) throw error;
        return false;
      });

    it('reports a cancelled prompt as a cancellation, while other phrase readers still get null', async () => {
      const wallet = await importWallet();
      failUnlock(new Error('User canceled the operation.'));
      await expect(enableSolanaAccount()).rejects.toBeInstanceOf(SolanaAuthenticationCancelled);
      expect(await getSeedPhrase(wallet.id)).toBeNull();
      expect(Navigation.handleAction).not.toHaveBeenCalled();
    });

    it('reports missing, mismatched and unreadable phrases as failures', async () => {
      const wallet = await importWallet();
      const entry = `${wallet.id}_rainbowSeedPhrase`;
      const stored = native.entries.get(entry) ?? '';
      const expectFailure = async () => {
        const error = await enableSolanaAccount().catch(reason => reason);
        expect(error).toEqual(new Error('Unable to unlock the recovery phrase.'));
        expect(error).not.toBeInstanceOf(SolanaAuthenticationCancelled);
      };

      native.entries.delete(entry);
      await expectFailure();
      native.entries.set(entry, JSON.stringify({ ...JSON.parse(stored), id: 'another-wallet' }));
      await expectFailure();
      native.entries.set(entry, 'not json');
      await expectFailure();
      failUnlock(new Error('Wrapped error: User not authenticated'));
      await expectFailure();
    });

    it.each([
      ['closing the PIN screen', null, SolanaAuthenticationCancelled],
      ['a PIN lockout', Date.now() + 60_000, 'Unable to unlock the recovery phrase.'],
    ])('distinguishes %s', async (_name, lockedUntil, expected) => {
      const { userPin } = await importWithAndroidPin();
      expect(userPin).toBe(PIN);
      vi.mocked(getAuthTimelock).mockResolvedValue(lockedUntil);
      vi.mocked(Navigation.handleAction).mockImplementation((...[, params]) => (params as { onCancel: () => void }).onCancel());
      await expect(enableSolanaAccount()).rejects.toThrow(expected);
    });

    it('asks for the Android PIN once', async () => {
      await importWithAndroidPin();
      enterPinWhenAsked(PIN);
      await enableSolanaAccount();
      expect(Navigation.handleAction).toHaveBeenCalledTimes(1);
      expect(storedSolanaKeys()).toHaveLength(1);
    });
  });

  it('reuses the Android PIN without prompting again or logging it', async () => {
    const debug = vi.spyOn(logger, 'debug');
    await importWithAndroidPin();

    expect(Navigation.handleAction).not.toHaveBeenCalled();
    expect(native.entries.get(`${solanaAddress(0)}${SOLANA_KEY_SUFFIX}`)).toContain('cipher');
    expect(JSON.stringify(debug.mock.calls)).not.toContain(PIN);
  });

  it('does not log the recovery phrase or keys when setup fails', async () => {
    const calls = (['debug', 'info', 'log', 'warn', 'error'] as const).map(level => vi.spyOn(logger, level).mock.calls);
    failSolanaWritesOnce(new Error('Keychain write failed'));
    await createWallet({ seed: PHRASE });

    const logged = JSON.stringify(calls);
    expect(logged).not.toContain(PHRASE);
    expect(logged).not.toContain(Wallet.fromMnemonic(PHRASE).privateKey.slice(2));
    expect(logged).not.toContain('ed25519-seed-base58');
  });
});
