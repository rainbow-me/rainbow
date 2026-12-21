import { requireAddress } from '@/features/address/core/requireAddress';
import { logger, RainbowError } from '@/logger';
import { pendingTransactionsActions } from '@/state/pendingTransactions';

import { buildCashPurchaseTransaction, type CompletedBuyOrder } from './buildCashPurchaseTransaction';

/** Adds a completed ramp order to the order wallet's pending transactions, which also shows its toast. */
export function recordCashPurchase(order: CompletedBuyOrder, source: string): void {
  try {
    const walletAddress = requireAddress(order.walletAddress, `[${source}] ramp returned an invalid wallet address`);
    pendingTransactionsActions.addPendingTransaction({
      address: walletAddress,
      pendingTransaction: buildCashPurchaseTransaction({ order, walletAddress }),
    });
  } catch (error) {
    logger.error(new RainbowError(`[${source}] failed to enqueue purchase transaction`, error), {
      orderId: order.id,
      transactionHash: order.transactionHash,
    });
  }
}
