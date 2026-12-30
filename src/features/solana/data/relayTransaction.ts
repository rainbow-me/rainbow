import isEqual from 'react-fast-compare';

import {
  buildTransactionTitle,
  TransactionDirection,
  TransactionStatus,
  type RainbowTransaction,
} from '@/entities/transactions/transaction';
import { getRelayV2Service } from '@/features/solana/data/relayService';
import { convertRawAmountToBalance } from '@/helpers/utilities';
import { RelayExecutionStatus, type ExecutionStatus, type RelayExecutionId } from '@rainbow-me/solana-sdk';

export type RelayV2Transaction = RainbowTransaction & {
  relayExecutionId: RelayExecutionId;
  relayV2: NonNullable<RainbowTransaction['relayV2']>;
};

export function isRelayV2Transaction(transaction: RainbowTransaction): transaction is RelayV2Transaction {
  return !!transaction.relayV2 && !!transaction.relayExecutionId;
}

export async function readRelayV2Status(transaction: RelayV2Transaction): Promise<ExecutionStatus> {
  const relay = getRelayV2Service();
  try {
    return { ...(await relay.getStatus(transaction.relayExecutionId)), executionId: transaction.relayExecutionId };
  } catch (error) {
    const now = Date.now();
    // The relay deletes expired, unaccepted preparations and retains accepted executions.
    if (!(transaction.relayV2.expiresAtMs <= now && relay.isExecutionNotFoundError(error))) throw error;
    return {
      executionId: transaction.relayExecutionId,
      status: RelayExecutionStatus.Failed,
      updatedAtMs: now,
      error: { code: 'EXECUTION_NOT_FOUND', message: 'The swap expired before it was submitted.' },
    };
  }
}

export function applyRelayV2Status(
  transaction: RelayV2Transaction,
  result: Pick<ExecutionStatus, 'status' | 'onchain'>
): RelayV2Transaction {
  // A late submission response or status request must not regress an already settled execution.
  if (transaction.status !== TransactionStatus.pending) return transaction;
  const status =
    result.status === RelayExecutionStatus.Confirmed
      ? TransactionStatus.confirmed
      : result.status === RelayExecutionStatus.Failed || result.status === RelayExecutionStatus.Reverted
        ? TransactionStatus.failed
        : TransactionStatus.pending;
  const onchain = result.onchain ?? transaction.relayV2.onchain;
  const source = onchain?.source;
  const hash = (source?.kind === 'evm' ? source.hashes[0] : source?.signatures[0]) ?? transaction.hash;
  const updated = {
    ...transaction,
    status,
    title: buildTransactionTitle(transaction.type, status),
    hash,
    changes: status === TransactionStatus.pending ? transaction.changes : getSettledChanges(transaction.changes),
    relayV2: { ...transaction.relayV2, status: result.status, onchain },
  };
  // Polling usually finds no change; keep the same record so the queue is not rewritten.
  return isEqual(updated, transaction) ? transaction : updated;
}

/**
 * Settled displays read amounts from the asset balance. The input amount is exact (attempted, if the swap failed),
 * but relay status does not report the received amount, so it stays unavailable until Solana history is supported.
 */
function getSettledChanges(changes: RainbowTransaction['changes']): RainbowTransaction['changes'] {
  return changes?.map(change => {
    if (!change) return change;
    const isSpent = change.direction === TransactionDirection.OUT && change.value != null;
    return {
      ...change,
      asset: { ...change.asset, balance: isSpent ? convertRawAmountToBalance(change.value ?? 0, change.asset) : undefined },
    };
  });
}
