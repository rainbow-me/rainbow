import { Wallet } from '@ethersproject/wallet';
import { ed25519 } from '@noble/curves/ed25519';
import * as bip39 from 'bip39';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthenticationCancelledError } from '@/features/local-auth/authenticationCancelledError';
import { ErrorType } from '@/features/local-auth/keychain';
import { base58Decode, base58Encode } from '@/features/solana/core/address';
import * as derivation from '@/features/solana/core/derivation';
import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { decodeSolanaKey } from '@/features/wallet/core/solanaAccount';
import { EncryptionType, type AccountPrivateKeyData, type RainbowWallet } from '@/features/wallet/types';
import { EthereumWalletType } from '@/helpers/walletTypes';
import { useWalletsStore } from '@/state/wallets/walletsStore';
import { SolanaCluster, type SolanaSigner } from '@rainbow-me/solana-sdk';

import { enableSolanaAccount, getSolanaSource } from './enableSolanaAccount';
import { withSolanaSigner } from './loadSolanaSigner';
import { readSolanaKey, saveSolanaKey } from './solanaKeychain';
import { getSolanaAccount, publishSolanaAccount, useAccountMetadataStore } from './stores/accountMetadataStore';
import { getSeedPhrase } from './walletKeychain';

vi.mock('@/env', () => ({ IS_DEV: false, IS_TEST: true, IS_PROD: false, IS_STORE_INSTALL: true }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, NativeModules: {} }));
vi.mock('@/state/wallets/walletsStore', () => ({ useWalletsStore: { getState: vi.fn() } }));
vi.mock('@/features/solana/hooks/useIsSolanaEnabled', () => ({ useIsSolanaEnabled: { getState: vi.fn() } }));
vi.mock('@/features/local-auth/keychain', () => ({ ErrorType: { UserCanceled: -1 } }));
vi.mock('./walletKeychain', () => ({ getSeedPhrase: vi.fn() }));
vi.mock('./solanaKeychain', () => ({ readSolanaKey: vi.fn(), saveSolanaKey: vi.fn() }));

const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const evm = Wallet.fromMnemonic(phrase, "m/44'/60'/0'/0/2").address;
const wallet: RainbowWallet = {
  id: 'test',
  type: EthereumWalletType.mnemonic,
  name: 'Test',
  color: 0,
  imported: true,
  primary: true,
  encryptionType: EncryptionType.keychain,
  addresses: [{ address: evm, index: 2, label: 'Third', avatar: null, color: 1, visible: true }],
};
let state: ReturnType<typeof useWalletsStore.getState>;
const node = derivation.deriveSolanaAccountNode(bip39.mnemonicToSeedSync(phrase), 2);
const key: AccountPrivateKeyData = {
  address: node.address,
  privateKey: base58Encode(node.privateKey),
  format: 'ed25519-seed-base58',
  version: 1,
};
const record = {
  walletId: 'test',
  index: 2,
  sourceEvmAddress: evm,
  namespace: 'solana' as const,
  version: 1 as const,
  address: node.address,
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  state = {
    wallets: { test: structuredClone(wallet) },
    selected: wallet,
    accountAddress: evm,
    walletReady: true,
  } as unknown as typeof state;
  vi.mocked(useWalletsStore.getState).mockImplementation(() => state);
  vi.mocked(useIsSolanaEnabled.getState).mockReturnValue(true);
  vi.mocked(getSeedPhrase).mockResolvedValue({ id: 'test', seedphrase: phrase, version: 1 });
  vi.mocked(readSolanaKey).mockResolvedValue(decodeSolanaKey(key, key.address));
  useAccountMetadataStore.setState({ accounts: {} });
});

describe('additive Solana wallet lifecycle', () => {
  it('allows store installs only while the Solana flag is enabled', () => {
    expect(getSolanaSource()).toEqual({ walletId: 'test', index: 2, sourceEvmAddress: evm });
    vi.mocked(useIsSolanaEnabled.getState).mockReturnValue(false);
    expect(getSolanaSource).toThrow();
  });

  it('derives the selected index, saves the key and preserves the existing wallet profile', async () => {
    expect(await enableSolanaAccount()).toEqual(record);
    expect(saveSolanaKey).toHaveBeenCalledWith(key.address, expect.any(Uint8Array));
    expect(getSolanaAccount('test', 2)).toEqual(record);
    expect(state.wallets.test).toEqual(wallet);
  });

  it.each([false, true])('clears seed and derived key bytes after persistence (failure: %s)', async fails => {
    const seed = bip39.mnemonicToSeedSync(phrase);
    vi.spyOn(bip39, 'mnemonicToSeed').mockResolvedValueOnce(seed);
    const derived = derivation.deriveSolanaAccountNode(seed, 2);
    vi.spyOn(derivation, 'deriveSolanaAccountNode').mockReturnValueOnce(derived);
    vi.mocked(saveSolanaKey).mockImplementationOnce(async (address, privateKey) => {
      expect(address).toBe(node.address);
      expect(privateKey).toEqual(node.privateKey);
      if (fails) throw new Error('save failed');
    });
    const result = await enableSolanaAccount().catch(error => error);
    expect(result).toEqual(fails ? new Error('save failed') : record);
    expect(seed.every(byte => byte === 0)).toBe(true);
    expect(derived.privateKey.every(byte => byte === 0)).toBe(true);
    expect(derived.chainCode.every(byte => byte === 0)).toBe(true);
  });

  it('does not publish on persistence failure or authentication cancellation', async () => {
    vi.mocked(saveSolanaKey).mockRejectedValueOnce(new Error('save failed'));
    await expect(enableSolanaAccount()).rejects.toThrow('save failed');
    expect(getSolanaAccount('test', 2)).toBeUndefined();
    vi.mocked(getSeedPhrase).mockResolvedValueOnce(ErrorType.UserCanceled);
    await expect(enableSolanaAccount()).rejects.toBeInstanceOf(AuthenticationCancelledError);
    expect(getSolanaAccount('test', 2)).toBeUndefined();
  });

  it('does not derive or persist after cancellation and permits a fresh attempt', async () => {
    const derive = vi.spyOn(derivation, 'deriveSolanaAccountNode');
    vi.mocked(getSeedPhrase).mockResolvedValueOnce(ErrorType.UserCanceled);
    await expect(enableSolanaAccount()).rejects.toBeInstanceOf(AuthenticationCancelledError);
    expect(derive).not.toHaveBeenCalled();
    expect(saveSolanaKey).not.toHaveBeenCalled();
    expect(getSolanaAccount('test', 2)).toBeUndefined();
    await expect(enableSolanaAccount()).resolves.toEqual(record);
  });

  it('reports an unavailable recovery phrase as a real failure', async () => {
    vi.mocked(getSeedPhrase).mockResolvedValueOnce(null);
    await expect(enableSolanaAccount()).rejects.toThrow('Unable to unlock the recovery phrase.');
    expect(saveSolanaKey).not.toHaveBeenCalled();
    expect(getSolanaAccount('test', 2)).toBeUndefined();
  });

  it.each(['authentication', 'key persistence'])('enables the captured account when selection changes during %s', async stage => {
    const switchWallet = () => {
      const other = {
        ...wallet,
        id: 'other',
        addresses: [{ ...wallet.addresses[0], address: '0x0000000000000000000000000000000000000002' as const }],
      };
      state.wallets.other = other;
      state.selected = other;
      state.accountAddress = other.addresses[0].address;
    };
    if (stage === 'authentication') {
      vi.mocked(getSeedPhrase).mockImplementationOnce(async () => {
        switchWallet();
        return { id: 'test', seedphrase: phrase, version: 1 };
      });
    } else {
      vi.mocked(saveSolanaKey).mockImplementationOnce(async () => switchWallet());
    }
    expect(await enableSolanaAccount()).toEqual(record);
    expect(getSeedPhrase).toHaveBeenCalledWith('test');
    expect(saveSolanaKey).toHaveBeenCalledWith(key.address, expect.any(Uint8Array));
    expect(getSolanaAccount('test', 2)).toEqual(record);
    expect(getSolanaAccount('other', 2)).toBeUndefined();
    expect(state.selected?.id).toBe('other');
  });

  it('publishes captured-account metadata without rechecking wallet existence', async () => {
    vi.mocked(saveSolanaKey).mockImplementationOnce(async () => {
      state.wallets = {};
    });
    expect(await enableSolanaAccount()).toEqual(record);
    expect(getSolanaAccount('test', 2)).toEqual(record);
    expect(getSolanaSource).toThrow();
  });

  it('rejects unsupported, disabled, damaged and deleted sources', () => {
    for (const type of [EthereumWalletType.readOnly, EthereumWalletType.privateKey, EthereumWalletType.bluetooth]) {
      state.wallets.test.type = type;
      expect(getSolanaSource).toThrow();
    }
    state.wallets.test.type = EthereumWalletType.mnemonic;
    vi.mocked(useIsSolanaEnabled.getState).mockReturnValue(false);
    expect(getSolanaSource).toThrow();
    vi.mocked(useIsSolanaEnabled.getState).mockReturnValue(true);
    publishSolanaAccount(record);
    state.wallets.test.damaged = true;
    expect(getSolanaSource).toThrow();
    expect(getSolanaAccount('test', 2)).toEqual(record);
    state.wallets = {};
    expect(getSolanaSource).toThrow();
    expect(getSolanaAccount('test', 2)).toEqual(record);
  });

  it('does not persist a signer derived from a mnemonic that does not own the source EVM address', async () => {
    state.accountAddress = '0x0000000000000000000000000000000000000002';
    state.wallets.test.addresses[0].address = state.accountAddress;
    await expect(enableSolanaAccount()).rejects.toThrow('does not match');
    expect(saveSolanaKey).not.toHaveBeenCalled();
  });

  it('signs with the stored key and destroys the signer capability when its scope ends', async () => {
    publishSolanaAccount(record);
    const bytes = decodeSolanaKey(key, key.address);
    vi.mocked(readSolanaKey).mockResolvedValue(bytes);
    let retained: SolanaSigner | undefined;
    const messageBytes = new Uint8Array([1, 2]);
    await withSolanaSigner(record, async signer => {
      retained = signer;
      const signature = await signer.signTransactionMessage({ cluster: SolanaCluster.Mainnet, messageBytes });
      expect(ed25519.verify(signature, messageBytes, base58Decode(record.address)!)).toBe(true);
      await expect(signer.signTransactionMessage({ cluster: SolanaCluster.Devnet, messageBytes })).rejects.toThrow();
      state.accountAddress = '0x0000000000000000000000000000000000000002';
      await expect(signer.signTransactionMessage({ cluster: SolanaCluster.Mainnet, messageBytes })).rejects.toThrow();
    });
    expect(bytes.every(byte => byte === 0)).toBe(true);
    await expect(retained!.signTransactionMessage({ cluster: SolanaCluster.Mainnet, messageBytes })).rejects.toThrow();
  });
});
