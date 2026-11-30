import * as AbiFunction from 'ox/AbiFunction';
import type { Address } from 'ox/Address';

import type { Asset, Effect } from '../types';
import { addRead, decodeValue, type ContractQuery, type ContractResult, type StateQueries, type StateResults } from './contractReader';
import { formatAmount, getNftAsset, type TokenMetadata } from './tokenMetadata';
import type { TokenActivity } from './transactionLogs';

const BALANCE_OF = AbiFunction.from('function balanceOf(address owner) view returns (uint256)');
const MULTI_BALANCE_OF = AbiFunction.from('function balanceOf(address owner, uint256 id) view returns (uint256)');

/**
 * Binds measured balances to their reads.
 * ERC-721 movements are already known from its transfer events.
 */
export function prepareBalanceChanges(
  activity: TokenActivity,
  wallet: Address,
  queries: StateQueries
): (results: StateResults, token: TokenMetadata) => Effect[] {
  const target = activity.address;
  const balance = activity.erc20Balance ? measureBalance(queries, { target, data: AbiFunction.encodeData(BALANCE_OF, [wallet]) }) : null;
  const editions = activity.erc1155Balances
    ? Array.from(activity.erc1155Balances, tokenId => ({
        tokenId,
        amount: measureBalance(queries, { target, data: AbiFunction.encodeData(MULTI_BALANCE_OF, [wallet, tokenId]) }),
      }))
    : undefined;

  return (results, token) => {
    const changes: Effect[] = [];

    if (balance) {
      const asset: Asset<'token'> = { kind: 'token', address: token.address, label: token.label };
      const change = getBalanceChange(asset, balance(results), token.decimals);
      if (change) changes.push(change);
    }

    activity.erc721Transfers?.forEach((amount, tokenId) => {
      const change = getBalanceChange(getNftAsset(token, tokenId), amount, 0);
      if (change) changes.push(change);
    });

    editions?.forEach(edition => {
      const change = getBalanceChange(getNftAsset(token, edition.tokenId), edition.amount(results), 0);
      if (change) changes.push(change);
    });

    return changes;
  };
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
