import { address as solanaAddress } from '@solana/addresses';

import { type AddressOrEth } from '@/__swaps__/types/assets';
import { rainbowToastsActions } from '@/components/rainbow-toast/useRainbowToastsStore';
import { buildTransactionTitle, isPendingTransaction, TransactionDirection, TransactionStatus } from '@/entities/transactions/transaction';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { type SwapAsset } from '@/features/solana/core/swap';
import { applyRelayV2Status, isRelayV2Transaction, type RelayV2Transaction } from '@/features/solana/data/relayTransaction';
import { type PreparedSwap } from '@/features/solana/data/swapTypes';
import { type ParsedAsset } from '@/resources/assets/types';
import { pendingTransactionsActions, usePendingTransactionsStore } from '@/state/pendingTransactions';
import { type ExecutionStatus, type RelayExecutionId } from '@rainbow-me/solana-sdk';

const NATIVE_SOL_REFERENCE = solanaAddress('So11111111111111111111111111111111111111111');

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
  const input = toTransactionAsset(trade.inputAsset);
  const output = toTransactionAsset(trade.outputAsset);
  const transaction: RelayV2Transaction = {
    chainId: input.chainId,
    from: trade.sourceChain === 'evm' ? address : trade.account.address,
    to: trade.outputAsset.chain === 'evm' ? address : trade.account.address,
    hash: trade.prepared.executionId,
    relayExecutionId: trade.prepared.executionId,
    relayV2: { status: 'SUBMISSION_UNCERTAIN', expiresAtMs: Number(trade.prepared.review.expiresAt) * 1000 },
    status: TransactionStatus.pending,
    title: buildTransactionTitle('swap', TransactionStatus.pending),
    type: 'swap',
    network: input.network,
    timestamp: Date.now(),
    direction: TransactionDirection.OUT,
    asset: input,
    changes: [
      { asset: input, direction: TransactionDirection.OUT, value: trade.input.toString() },
      { asset: output, direction: TransactionDirection.IN, value: trade.prepared.review.output.amount.toString() },
    ],
  };
  pendingTransactionsActions.addPendingTransaction({ address, pendingTransaction: transaction });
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

function toTransactionAsset(asset: SwapAsset): ParsedAsset {
  const chainId = asset.chain === 'evm' ? asset.asset.chainId : SOLANA_CHAIN_ID;
  const address =
    asset.chain === 'evm'
      ? asset.asset.kind === 'native'
        ? useBackendNetworksStore.getState().getChainsNativeAsset()[asset.asset.chainId].address
        : (asset.asset.address.toLowerCase() as AddressOrEth)
      : asset.asset.kind === 'native'
        ? NATIVE_SOL_REFERENCE
        : asset.asset.address;
  return {
    address,
    chainId,
    uniqueId: `${address}_${chainId}`,
    name: asset.name,
    symbol: asset.symbol,
    network: asset.network,
    decimals: asset.decimals,
    isNativeAsset: asset.asset.kind === 'native',
    icon_url: asset.iconUrl,
  };
}
