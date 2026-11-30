import type { Address } from 'ox/Address';

import type { Effect, NativeCurrency } from '../types';
import type { StateQueries, StateResults } from './contractReader';
import { prepareApprovalChanges } from './tokenApprovals';
import { getBalanceChange, prepareBalanceChanges } from './tokenBalances';
import { prepareTokenMetadata } from './tokenMetadata';
import type { collectWalletActivity } from './transactionLogs';

/**
 * Completes wallet effects from traced activity and measured contract state.
 */
export async function readWalletChanges(
  activity: ReturnType<typeof collectWalletActivity>,
  wallet: Address,
  nativeCurrency: NativeCurrency,
  read: (queries: StateQueries) => Promise<StateResults>
): Promise<Effect[]> {
  const queries: StateQueries = { before: [], after: [] };
  const tokens = activity.tokens.map(token => ({
    metadata: prepareTokenMetadata(queries, token.address, token.erc20Balance || token.allowances !== undefined),
    balances: prepareBalanceChanges(token, wallet, queries),
    approvals: prepareApprovalChanges(token, wallet, queries),
  }));

  const results = await read(queries);
  const changes: Effect[] = [];
  const native = getBalanceChange({ kind: 'native', label: nativeCurrency.symbol }, activity.native, nativeCurrency.decimals);

  if (native) changes.push(native);

  for (const token of tokens) {
    const metadata = token.metadata(results);
    changes.push(...token.balances(results, metadata), ...token.approvals(results, metadata));
  }

  return changes;
}
