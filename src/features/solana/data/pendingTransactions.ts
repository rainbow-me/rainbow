import { rainbowToastsActions } from '@/components/rainbow-toast/useRainbowToastsStore';
import { isPendingTransaction, TransactionDirection, TransactionStatus } from '@/entities/transactions/transaction';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { applyRelayV2Status, isRelayV2Transaction, type RelayV2Transaction } from '@/features/solana/data/relayTransaction';
import { type PreparedSwap } from '@/features/solana/data/swapTypes';
import { convertNewTransactionToRainbowTransaction } from '@/parsers/transactions';
import { toTransactionAsset } from '@/raps/transactionAsset';
import { pendingTransactionsActions, usePendingTransactionsStore } from '@/state/pendingTransactions';
import { type ExecutionStatus, type RelayExecutionId } from '@rainbow-me/solana-sdk';

export function getRelayV2Transaction(address: string, executionId: RelayExecutionId): RelayV2Transaction | undefined {
  return usePendingTransactionsStore
    .getState()
    .pendingTransactions[
      address
    ]?.find((transaction): transaction is RelayV2Transaction => isRelayV2Transaction(transaction) && transaction.relayExecutionId === executionId);
}

export function trackRelayV2Swap(trade: PreparedSwap): void {
  const address = trade.account.sourceEvmAddress;
  if (getRelayV2Transaction(address, trade.prepared.executionId)) return;
  const chainsName = useBackendNetworksStore.getState().getChainsName();
  const input = toTransactionAsset({ asset: trade.inputAsset, chainName: chainsName[trade.inputAsset.chainId] });
  const output = toTransactionAsset({ asset: trade.outputAsset, chainName: chainsName[trade.outputAsset.chainId] });
  pendingTransactionsActions.addPendingTransaction({
    address,
    pendingTransaction: convertNewTransactionToRainbowTransaction({
      chainId: input.chainId,
      from: trade.sourceChain === 'evm' ? address : trade.account.address,
      to: isEvmChainId(trade.outputAsset.chainId) ? address : trade.account.address,
      hash: trade.prepared.executionId,
      relayExecutionId: trade.prepared.executionId,
      relayV2: { status: 'SUBMISSION_UNCERTAIN', expiresAtMs: Number(trade.prepared.review.expiresAt) * 1000 },
      status: TransactionStatus.pending,
      type: 'swap',
      network: input.network,
      direction: TransactionDirection.OUT,
      changes: [
        { asset: input, direction: TransactionDirection.OUT, value: trade.input.toString() },
        // Relay status reports no actual fill, so finished swaps keep the quoted output until Solana history is supported.
        { asset: output, direction: TransactionDirection.IN, value: trade.prepared.review.output.amount.toString() },
      ],
    }),
  });
}

export function updateRelayV2Transaction(
  address: string,
  executionId: RelayExecutionId,
  status: Pick<ExecutionStatus, 'status' | 'onchain'>
): void {
  const transaction = getRelayV2Transaction(address, executionId);
  if (!transaction || !isPendingTransaction(transaction)) return;
  const resolvedTransaction = applyRelayV2Status(transaction, status);
  pendingTransactionsActions.applyTransactionResolution({
    address,
    pendingTransaction: transaction,
    resolvedTransaction,
  });
  if (resolvedTransaction.status !== TransactionStatus.pending) rainbowToastsActions.handleTransaction(resolvedTransaction);
}
