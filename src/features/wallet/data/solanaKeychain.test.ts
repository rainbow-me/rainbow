import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthenticationCancelledError } from '@/features/local-auth/authenticationCancelledError';
import * as kc from '@/features/local-auth/keychain';
import { base58Encode } from '@/features/solana/core/address';
import { deriveSolanaAccountNode } from '@/features/solana/core/derivation';

import { readSolanaKey, saveSolanaKey } from './solanaKeychain';

vi.mock('@/features/local-auth/keychain', () => ({
  ErrorType: { UserCanceled: -1, Unavailable: -3 },
  getPrivateAccessControlOptions: vi.fn(),
  getObject: vi.fn(),
  setObject: vi.fn(),
  has: vi.fn(),
}));

const node = deriveSolanaAccountNode(new Uint8Array(64).fill(1), 0);
const record = {
  address: node.address,
  privateKey: base58Encode(node.privateKey),
  format: 'ed25519-seed-base58',
  version: 1,
};
const options = { accessControl: 'UserPresence', accessible: 'WhenUnlockedThisDeviceOnly' };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(kc.getPrivateAccessControlOptions).mockResolvedValue(options as Awaited<ReturnType<typeof kc.getPrivateAccessControlOptions>>);
  vi.mocked(kc.has).mockResolvedValue(false);
  vi.mocked(kc.getObject).mockResolvedValue({ value: record, error: undefined });
});

describe('Solana keychain isolation', () => {
  it('uses the shared policy unchanged when it returns simulator options', async () => {
    vi.mocked(kc.getPrivateAccessControlOptions).mockResolvedValue({});
    await saveSolanaKey(node.address, node.privateKey);
    expect(kc.setObject).toHaveBeenCalledWith(`${record.address}_rainbowSolanaPrivateKey`, record, {
      authenticationPrompt: { title: 'Authenticate to use Solana' },
    });
    const bytes = await readSolanaKey(record.address);
    expect(bytes).toEqual(node.privateKey);
    bytes.fill(0);
    expect(kc.getObject).toHaveBeenCalledTimes(1);
  });

  it('reads through the shared keychain without requesting write access-control options', async () => {
    vi.mocked(kc.getPrivateAccessControlOptions).mockRejectedValue(new Error('Write options must not be needed for reads'));
    const bytes = await readSolanaKey(record.address);
    expect(bytes).toEqual(node.privateKey);
    bytes.fill(0);
    expect(kc.getPrivateAccessControlOptions).not.toHaveBeenCalled();
    expect(kc.getObject).toHaveBeenCalledWith(`${record.address}_rainbowSolanaPrivateKey`, {
      authenticationPrompt: { title: 'Authenticate to use Solana' },
    });
  });

  it('writes a protected, network-independent record outside the legacy backup suffix without reading it back', async () => {
    await saveSolanaKey(node.address, node.privateKey);
    expect(kc.has).toHaveBeenCalledWith(`${record.address}_rainbowSolanaPrivateKey`);
    expect(kc.setObject).toHaveBeenCalledWith(`${record.address}_rainbowSolanaPrivateKey`, record, {
      ...options,
      authenticationPrompt: { title: 'Authenticate to use Solana' },
    });
    expect(kc.getObject).not.toHaveBeenCalled();
    expect(vi.mocked(kc.setObject).mock.calls[0][2]).not.toHaveProperty('androidEncryptionPin');
  });

  it('propagates write failures', async () => {
    vi.mocked(kc.setObject).mockRejectedValue(new Error('Write failed'));
    await expect(saveSolanaKey(node.address, node.privateKey)).rejects.toThrow('Write failed');
    expect(kc.getObject).not.toHaveBeenCalled();
  });

  it('preserves an existing entry without reading it or preparing a replacement', async () => {
    vi.mocked(kc.has).mockResolvedValue(true);
    vi.mocked(kc.setObject).mockRejectedValue(new Error('Replacement failed'));
    await expect(saveSolanaKey(node.address, node.privateKey)).resolves.toBeUndefined();
    expect(kc.has).toHaveBeenCalledWith(`${record.address}_rainbowSolanaPrivateKey`);
    expect(kc.getPrivateAccessControlOptions).not.toHaveBeenCalled();
    expect(kc.setObject).not.toHaveBeenCalled();
    expect(kc.getObject).not.toHaveBeenCalled();
  });

  it('propagates existence-check failures without attempting a write', async () => {
    const error = new Error('Keychain unavailable');
    vi.mocked(kc.has).mockRejectedValue(error);
    await expect(saveSolanaKey(node.address, node.privateKey)).rejects.toBe(error);
    expect(kc.getPrivateAccessControlOptions).not.toHaveBeenCalled();
    expect(kc.setObject).not.toHaveBeenCalled();
    expect(kc.getObject).not.toHaveBeenCalled();
  });

  it('propagates authentication cancellation when reading', async () => {
    vi.mocked(kc.getObject).mockResolvedValue({ value: undefined, error: kc.ErrorType.UserCanceled });
    await expect(readSolanaKey(record.address)).rejects.toBeInstanceOf(AuthenticationCancelledError);
    expect(kc.setObject).not.toHaveBeenCalled();
    await expect(readSolanaKey(`solana:mainnet:${record.address}`)).rejects.toThrow();
  });

  it('does not expose stored content through JSON parsing errors', async () => {
    vi.mocked(kc.getObject).mockRejectedValue(new SyntaxError('unexpected secret bytes'));
    await expect(readSolanaKey(record.address)).rejects.toThrow('Unable to read the Solana key record.');
  });
});
