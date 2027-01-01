import type { RainbowTransaction } from '@/entities/transactions';
import { ChainId } from '@/features/network/types/backendNetworks';
import { time } from '@/framework/core/utils/time';
import { getProvider } from '@/handlers/web3';
import { nonceActions } from '@/state/nonces';

/**
 * Chains whose sequencer acknowledges `eth_sendRawTransaction` on admission and
 * may later drop a transaction without a receipt (nonce gap, same-nonce
 * resubmission while the first is queued, fee cap below base fee, queue timeout).
 *
 * @see https://docs.arbitrum.io/notices/transaction-submission-changes-notice
 */
const SILENT_DROP_CHAIN_IDS: ReadonlySet<number> = new Set([ChainId.arbitrum, ChainId.arbitrumNova, ChainId.arbitrumSepolia]);

/**
 * How long a transaction can stay unknown to the node before it counts as dropped.
 * Sub-second blocks mean a healthy transaction is visible to the node well within this window.
 */
export const SILENT_DROP_GRACE_PERIOD_MS = time.seconds(30);

/**
 * Tells whether a still-pending wallet transaction was dropped by the sequencer
 * without a receipt. A transaction counts as dropped once its grace period has
 * passed and the chain's node no longer knows its hash.
 *
 * When it was dropped and its nonce was never used, the local nonce is rolled back
 * so the next transaction reuses it instead of leaving a gap (which would be dropped too).
 */
export async function detectSilentlyDroppedTransaction(transaction: RainbowTransaction, now = Date.now()): Promise<boolean> {
  const { chainId, from, hash, nonce, timestamp } = transaction;

  if (!SILENT_DROP_CHAIN_IDS.has(chainId)) return false;
  if (!hash || !from || typeof nonce !== 'number' || nonce < 0) return false;
  if (!timestamp || now - timestamp < SILENT_DROP_GRACE_PERIOD_MS) return false;

  const provider = getProvider({ chainId });
  const [knownTransaction, latestTransactionCount] = await Promise.all([
    provider.getTransaction(hash),
    provider.getTransactionCount(from, 'latest'),
  ]);

  if (knownTransaction) return false;

  if (latestTransactionCount <= nonce) {
    rollBackLocalNonce({ address: from, chainId, nonce });
  }

  return true;
}

function rollBackLocalNonce({ address, chainId, nonce }: { address: string; chainId: ChainId; nonce: number }): void {
  const currentNonce = nonceActions.getNonce({ address, chainId })?.currentNonce;
  if (currentNonce === undefined || currentNonce < nonce) return;

  nonceActions.setNonce({ address, chainId, currentNonce: nonce - 1 });
}
