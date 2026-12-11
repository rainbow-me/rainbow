import * as AbiFunction from 'ox/AbiFunction';
import type { Address } from 'ox/Address';

import { formatAmount } from '../tokenDisplay';
import type { Asset, Effect } from '../types';
import { addRead, decodeValue, type ContractQuery, type ContractResult, type StateQueries, type StateResults } from './contractReader';
import { getNftAsset, type TokenEffectReader } from './tokenMetadata';
import type { TokenActivity } from './transactionLogs';

const BALANCE_OF = AbiFunction.from('function balanceOf(address owner) view returns (uint256)');
const MULTI_BALANCE_OF = AbiFunction.from('function balanceOf(address owner, uint256 id) view returns (uint256)');

/**
 * Binds measured balances to their reads.
 * ERC-721 movements are already known from its transfer events.
 */
export function prepareBalanceChanges(activity: TokenActivity, wallet: Address, queries: StateQueries, effects: TokenEffectReader[]): void {
  const target = activity.address;
  if (activity.erc20Balance) {
    const balance = measureBalance(queries, { target, data: AbiFunction.encodeData(BALANCE_OF, [wallet]) });
    effects.push((results, { asset, decimals }) => getBalanceChange(asset, balance(results), decimals));
  }

  activity.erc721Transfers?.forEach((amount, id) => {
    effects.push((_, token) => getBalanceChange(getNftAsset(token.asset, id), amount, 0));
  });

  activity.erc1155Balances?.forEach(id => {
    const balance = measureBalance(queries, { target, data: AbiFunction.encodeData(MULTI_BALANCE_OF, [wallet, id]) });
    effects.push((results, token) => getBalanceChange(getNftAsset(token.asset, id), balance(results), 0));
  });
}

/**
 * Classifies direction and supplies an exact, positive display amount.
 */
export function getBalanceChange(asset: Asset<'native' | 'token' | 'nft'>, amount: bigint | null, decimals: number | null): Effect | null {
  if (amount === null) return { action: 'unavailable', subject: 'balance', asset };
  if (amount === 0n) return null;

  return { action: amount < 0n ? 'send' : 'receive', asset, quantity: formatAmount(amount < 0n ? -amount : amount, decimals) };
}

function measureBalance(queries: StateQueries, query: ContractQuery): (results: StateResults) => bigint | null {
  const before = addRead(queries, 'before', query, decodeBalance);
  const after = addRead(queries, 'after', query, decodeBalance);

  return results => {
    const initial = before(results);
    const final = after(results);
    return initial === null || final === null ? null : final - initial;
  };
}

function decodeBalance(result: ContractResult): bigint | null {
  return result.exists ? decodeValue(BALANCE_OF, result) : 0n;
}
