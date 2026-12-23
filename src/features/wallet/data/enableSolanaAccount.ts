import { HDNode, isValidMnemonic } from '@ethersproject/hdnode';

import * as keychain from '@/features/local-auth/keychain';
import { deriveSolanaAccountNode } from '@/features/solana/core/derivation';
import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { getHdPath, WalletLibraryType } from '@/features/wallet/core/walletLibrary';
import { saveSolanaKey, SolanaAuthenticationCancelled } from '@/features/wallet/data/solanaKeychain';
import { getSolanaAccount, publishSolanaAccount, type EnabledSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { getSeedPhraseOrCancellation } from '@/features/wallet/data/walletKeychain';
import { type AccountRef, type RainbowAccount } from '@/features/wallet/types';
import { deriveSeedFromMnemonic } from '@/features/wallet/utils/deriveSeedFromMnemonic';
import { getAuthTimelock } from '@/handlers/localstorage/globalSettings';
import { WrappedAlert as Alert } from '@/helpers/alert';
import { EthereumWalletType } from '@/helpers/walletTypes';
import * as i18n from '@/languages';
import { ensureError, logger, RainbowError } from '@/logger';
import { useWalletsStore } from '@/state/wallets/walletsStore';

export type SolanaSource = AccountRef & { sourceEvmAddress: string };

export function getSolanaSource(): SolanaSource {
  if (!useIsSolanaEnabled.getState()) throw new Error('Enable the Solana feature flag.');
  const state = useWalletsStore.getState();
  const wallet = state.selected && state.wallets[state.selected.id];
  const account = wallet?.addresses.find(item => item.address.toLowerCase() === state.accountAddress.toLowerCase());
  if (!state.walletReady || wallet?.type !== EthereumWalletType.mnemonic || !account?.visible || wallet.damaged) {
    throw new Error('Select an accessible recovery phrase wallet.');
  }
  return { walletId: wallet.id, index: account.index, sourceEvmAddress: account.address };
}

export function assertSolanaSource(source: SolanaSource): void {
  const current = getSolanaSource();
  if (
    current.walletId !== source.walletId ||
    current.index !== source.index ||
    current.sourceEvmAddress.toLowerCase() !== source.sourceEvmAddress.toLowerCase()
  ) {
    throw new Error('The selected account changed. Start again from that account.');
  }
}

export function getEnabledSolanaAccount(): EnabledSolanaAccount {
  const source = getSolanaSource();
  const record = getSolanaAccount(source.walletId, source.index);
  if (!record) throw new Error('Enable Solana for this account first.');
  return record;
}

let enabling = false;

export async function enableSolanaAccount(): Promise<EnabledSolanaAccount> {
  if (enabling) throw new Error('Solana is already being enabled.');
  const source = getSolanaSource();
  enabling = true;
  let seed: Uint8Array | undefined;
  try {
    const androidEncryptionPin = await authenticateWithPIN();
    const data = await getSeedPhraseOrCancellation(source.walletId, { androidEncryptionPin });
    if (data === keychain.ErrorType.UserCanceled) throw new SolanaAuthenticationCancelled();
    if (!data || data.id !== source.walletId || !isValidMnemonic(data.seedphrase)) throw new Error('Unable to unlock the recovery phrase.');
    seed = await deriveSeedFromMnemonic(data.seedphrase);
    return await pairSolanaAccount(seed, source, androidEncryptionPin);
  } finally {
    seed?.fill(0);
    // eslint-disable-next-line require-atomic-updates -- only the operation holding this lock reaches finally
    enabling = false;
  }
}

/**
 * Pairs Solana accounts with EVM accounts that were just created or imported, using the recovery phrase and PIN
 * the caller already has so the user is not asked to authenticate again.
 *
 * Never rejects. If any account fails, the others are still paired, the EVM accounts are unaffected, and the user is
 * told that Solana needs another try. `enableSolanaAccount` is that retry.
 */
export async function setUpSolanaAccounts({
  walletId,
  seedPhrase,
  accounts,
  androidEncryptionPin,
}: {
  walletId: string;
  seedPhrase: string;
  accounts: Pick<RainbowAccount, 'address' | 'index'>[];
  androidEncryptionPin?: string;
}): Promise<void> {
  // Private keys, watched addresses and hardware wallets are not valid recovery phrases.
  if (!useIsSolanaEnabled.getState() || !isValidMnemonic(seedPhrase)) return;
  let seed: Uint8Array | undefined;
  try {
    seed = await deriveSeedFromMnemonic(seedPhrase);
    const errors: unknown[] = [];
    for (const { address, index } of accounts) {
      try {
        await pairSolanaAccount(seed, { walletId, index, sourceEvmAddress: address }, androidEncryptionPin);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length) throw errors[0];
  } catch (error) {
    logger.error(new RainbowError('[setUpSolanaAccounts]: Failed to set up Solana', ensureError(error)));
    Alert.alert(i18n.t(i18n.l.wallet.solana_setup_failed.title), i18n.t(i18n.l.wallet.solana_setup_failed.message));
  } finally {
    seed?.fill(0);
  }
}

// ============ Helpers ======================================================== //

/** Resolves the Android PIN once so it covers both the phrase read and the key write. */
async function authenticateWithPIN(): Promise<string | undefined> {
  try {
    return await keychain.maybeAuthenticateWithPIN();
  } catch (error) {
    // The PIN screen rejects without a reason both when it is closed and when too many wrong attempts lock it.
    if (error !== undefined) throw error;
    const lockedUntil = await getAuthTimelock();
    if (lockedUntil && Date.now() < lockedUntil) throw new Error('Unable to unlock the recovery phrase.');
    throw new SolanaAuthenticationCancelled();
  }
}

/** Saves the paired key before publishing its metadata, so a published account always has a key. */
async function pairSolanaAccount(seed: Uint8Array, source: SolanaSource, androidEncryptionPin?: string): Promise<EnabledSolanaAccount> {
  const evmAddress = HDNode.fromSeed(seed).derivePath(getHdPath({ type: WalletLibraryType.bip39, index: source.index })).address;
  if (evmAddress.toLowerCase() !== source.sourceEvmAddress.toLowerCase())
    throw new Error('The recovery phrase does not match this EVM account.');
  const node = deriveSolanaAccountNode(seed, source.index);
  try {
    await saveSolanaKey(node.address, node.privateKey, { androidEncryptionPin });
    const record: EnabledSolanaAccount = { ...source, namespace: 'solana', address: node.address, version: 1 };
    publishSolanaAccount(record);
    return record;
  } finally {
    node.privateKey.fill(0);
    node.chainCode.fill(0);
  }
}
