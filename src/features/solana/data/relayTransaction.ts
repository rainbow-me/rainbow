import { buildTransactionTitle, TransactionStatus, type RainbowTransaction } from '@/entities/transactions/transaction';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { getRelayV2Service } from '@/features/solana/data/relayService';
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
  return {
    ...transaction,
    status,
    title: buildTransactionTitle(transaction.type, status),
    hash,
    explorerUrl:
      transaction.chainId === SOLANA_CHAIN_ID && hash !== transaction.relayExecutionId
        ? `https://solscan.io/tx/${hash}`
        : transaction.explorerUrl,
    relayV2: { ...transaction.relayV2, status: result.status, onchain },
  };
}
