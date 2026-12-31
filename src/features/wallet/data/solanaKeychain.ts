import { base58 } from '@scure/base';
import { type SetOptions } from 'react-native-keychain';

import * as keychain from '@/features/local-auth/keychain';
import { assertIsSolanaAddress, type SolanaAddress } from '@/features/solana/core/address';
import { decodeSolanaKey } from '@/features/wallet/core/solanaAccount';
import { type AccountPrivateKeyData } from '@/features/wallet/types';

const authenticationPrompt = { title: 'Authenticate to use Solana' };
const keyForAddress = (address: string) => {
  assertIsSolanaAddress(address);
  return `${address}_rainbowSolanaPrivateKey`;
};

export class SolanaAuthenticationCancelled extends Error {
  constructor() {
    super('Solana authentication was cancelled.');
  }
}

export async function readSolanaKey(address: string): Promise<Uint8Array> {
  const result = await keychain.getObject<AccountPrivateKeyData>(keyForAddress(address), { authenticationPrompt }).catch(() => {
    // JSON parser errors can include pieces of the stored secret.
    throw new Error('Unable to read the Solana key record.');
  });
  if (result.error === keychain.ErrorType.UserCanceled) throw new SolanaAuthenticationCancelled();
  if (result.error !== undefined) throw new Error('Unable to unlock the Solana key.');
  return decodeSolanaKey(result.value, address);
}

/**
 * Saves a key, replacing any entry already stored for the address. Entries outlive wallet removal and can be encrypted
 * with an Android PIN that no longer exists, so finding one does not mean the key can be read.
 *
 * Repeating setup is safe because an address only ever has one key. iOS removes the old entry before writing, so a
 * failed replacement can leave no entry; setting up again from the recovery phrase restores it.
 */
export async function saveSolanaKey(
  address: SolanaAddress,
  privateKey: Uint8Array,
  { androidEncryptionPin }: Pick<keychain.KeychainOptions<SetOptions>, 'androidEncryptionPin'> = {}
): Promise<void> {
  const options = await keychain.getPrivateAccessControlOptions();
  await keychain.setObject(
    keyForAddress(address),
    {
      address,
      privateKey: base58.encode(privateKey),
      format: 'ed25519-seed-base58',
      version: 1,
    } satisfies AccountPrivateKeyData,
    { ...options, authenticationPrompt, androidEncryptionPin }
  );
}
