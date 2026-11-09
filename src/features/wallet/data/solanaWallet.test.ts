import { Wallet } from '@ethersproject/wallet';
import * as bip39 from 'bip39';
import { getAddress } from 'viem';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { base58Encode } from '@/features/solana/core/address';
import * as derivation from '@/features/solana/core/derivation';
import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { decodeSolanaKey } from '@/features/wallet/core/solanaAccount';
import { EncryptionType, type AccountPrivateKeyData, type RainbowWallet } from '@/features/wallet/types';
import { EthereumWalletType } from '@/helpers/walletTypes';
import { getAccountAddress, getSelectedWallet } from '@/state/wallets/walletsStore';

import { enableSolanaAccount, getSolanaSource } from './enableSolanaAccount';
import { readSolanaKey, saveSolanaKey } from './solanaKeychain';
import { getSolanaAccount, publishSolanaAccount, useAccountMetadataStore } from './stores/accountMetadataStore';
import { getSeedPhrase } from './walletKeychain';

vi.mock('@/env', () => ({ IS_DEV: false, IS_TEST: true, IS_PROD: false, IS_STORE_INSTALL: true }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, NativeModules: {} }));
vi.mock('@/state/wallets/walletsStore', () => ({ getAccountAddress: vi.fn(), getSelectedWallet: vi.fn() }));
vi.mock('@/features/solana/hooks/useIsSolanaEnabled', () => ({ useIsSolanaEnabled: { getState: vi.fn() } }));
vi.mock('./walletKeychain', () => ({ getSeedPhrase: vi.fn() }));
vi.mock('./solanaKeychain', () => ({ readSolanaKey: vi.fn(), saveSolanaKey: vi.fn() }));

const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const evm = getAddress(Wallet.fromMnemonic(phrase, "m/44'/60'/0'/0/2").address);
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

let selectedWallet: RainbowWallet;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  selectedWallet = structuredClone(wallet);
  vi.mocked(getSelectedWallet).mockReturnValue(selectedWallet);
  vi.mocked(getAccountAddress).mockReturnValue(evm);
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
    expect(selectedWallet).toEqual(wallet);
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
    vi.mocked(getSeedPhrase).mockRejectedValueOnce(new Error('cancelled'));
    await expect(enableSolanaAccount()).rejects.toThrow('cancelled');
    expect(getSolanaAccount('test', 2)).toBeUndefined();
  });

  it.each(['authentication', 'key persistence'])('enables the captured account when selection changes during %s', async stage => {
    const switchWallet = () => {
      const other = {
        ...wallet,
        id: 'other',
        addresses: [{ ...wallet.addresses[0], address: '0x0000000000000000000000000000000000000002' as const }],
      };
      vi.mocked(getSelectedWallet).mockReturnValue(other);
      vi.mocked(getAccountAddress).mockReturnValue(other.addresses[0].address);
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
    expect(getSelectedWallet()?.id).toBe('other');
  });

  it('publishes captured-account metadata without rechecking wallet existence', async () => {
    vi.mocked(saveSolanaKey).mockImplementationOnce(async () => {
      vi.mocked(getSelectedWallet).mockReturnValue(null);
    });
    expect(await enableSolanaAccount()).toEqual(record);
    expect(getSolanaAccount('test', 2)).toEqual(record);
    expect(getSolanaSource).toThrow();
  });

  it('rejects unsupported, disabled, damaged and deleted sources', () => {
    for (const type of [EthereumWalletType.readOnly, EthereumWalletType.privateKey, EthereumWalletType.bluetooth]) {
      selectedWallet.type = type;
      expect(getSolanaSource).toThrow();
    }
    selectedWallet.type = EthereumWalletType.mnemonic;
    vi.mocked(useIsSolanaEnabled.getState).mockReturnValue(false);
    expect(getSolanaSource).toThrow();
    vi.mocked(useIsSolanaEnabled.getState).mockReturnValue(true);
    publishSolanaAccount(record);
    selectedWallet.damaged = true;
    expect(getSolanaSource).toThrow();
    expect(getSolanaAccount('test', 2)).toEqual(record);
    vi.mocked(getSelectedWallet).mockReturnValue(null);
    expect(getSolanaSource).toThrow();
    expect(getSolanaAccount('test', 2)).toEqual(record);
  });

  it('does not persist a signer derived from a mnemonic that does not own the source EVM address', async () => {
    const address = '0x0000000000000000000000000000000000000002';
    vi.mocked(getAccountAddress).mockReturnValue(address);
    selectedWallet.addresses[0].address = address;
    await expect(enableSolanaAccount()).rejects.toThrow('does not match');
    expect(saveSolanaKey).not.toHaveBeenCalled();
  });
});
