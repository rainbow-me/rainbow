import type { Address } from 'ox/Address';

import type { Effect, NativeCurrency } from '../types';
import type { StateQueries, StateResults } from './contractReader';
import { prepareApprovalChanges } from './tokenApprovals';
import { getBalanceChange, prepareBalanceChanges } from './tokenBalances';
import { prepareTokenMetadata, type TokenEffectReader } from './tokenMetadata';
import { hasFungibleActivity, type collectWalletActivity } from './transactionLogs';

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
  const tokens = activity.tokens.map(token => {
    const effects: TokenEffectReader[] = [];
    const metadata = prepareTokenMetadata(queries, token.address, hasFungibleActivity(token));
    prepareBalanceChanges(token, wallet, queries, effects);
    prepareApprovalChanges(token, wallet, queries, effects);
    return { metadata, effects };
  });

  const results = await read(queries);
  const changes: Effect[] = [];
  const native = getBalanceChange({ kind: 'native', label: nativeCurrency.symbol }, activity.native, nativeCurrency.decimals);

  if (native) changes.push(native);

  for (const token of tokens) {
    const metadata = token.metadata(results);
    for (const resolve of token.effects) {
      const effect = resolve(results, metadata);
      if (effect) changes.push(effect);
    }
  }

  return changes;
}
