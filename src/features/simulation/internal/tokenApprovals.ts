import * as AbiFunction from 'ox/AbiFunction';
import * as Address from 'ox/Address';

import type { Asset, Effect } from '../types';
import { addRead, decodeValue, type ContractResult, type StateQueries, type StateResults } from './contractReader';
import { formatAmount, getNftAsset, type TokenMetadata } from './tokenMetadata';
import type { TokenActivity } from './transactionLogs';

const ALLOWANCE = AbiFunction.from('function allowance(address owner, address spender) view returns (uint256)');
const GET_APPROVED = AbiFunction.from('function getApproved(uint256 tokenId) view returns (address)');
const IS_APPROVED_FOR_ALL = AbiFunction.from('function isApprovedForAll(address owner, address operator) view returns (bool)');

const MAX_ALLOWANCE = 2n ** 256n - 1n;
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

/**
 * Prepares allowance comparisons and final NFT permissions, retaining each read's subject.
 */
export function prepareApprovalChanges(
  activity: TokenActivity,
  wallet: Address.Address,
  queries: StateQueries
): (results: StateResults, token: TokenMetadata) => Effect[] {
  const target = activity.address;
  const allowances = activity.allowances
    ? Array.from(activity.allowances, spender => {
        const query = { target, data: AbiFunction.encodeData(ALLOWANCE, [wallet, spender]) };
        return {
          spender,
          before: addRead(queries, 'before', query, decodeInitialAllowance),
          after: addRead(queries, 'after', query, decodeAllowance),
        };
      })
    : undefined;

  const approvals = activity.tokenApprovals
    ? Array.from(activity.tokenApprovals, tokenId => ({
        tokenId,
        spender: addRead(queries, 'after', { target, data: AbiFunction.encodeData(GET_APPROVED, [tokenId]) }, result =>
          decodeValue(GET_APPROVED, result)
        ),
      }))
    : undefined;

  const operators = activity.operatorApprovals
    ? Array.from(activity.operatorApprovals, spender => ({
        spender,
        approved: addRead(queries, 'after', { target, data: AbiFunction.encodeData(IS_APPROVED_FOR_ALL, [wallet, spender]) }, result =>
          decodeValue(IS_APPROVED_FOR_ALL, result)
        ),
      }))
    : undefined;

  return (results, token) => {
    const changes: Effect[] = [];

    allowances?.forEach(({ spender, before, after }) => {
      const asset: Asset<'token'> = { kind: 'token', address: token.address, label: token.label };
      const change = getAllowanceChange(asset, spender, before(results), after(results), token.decimals);
      if (change) changes.push(change);
    });

    approvals?.forEach(({ tokenId, spender }) => {
      changes.push(getNftApproval(getNftAsset(token, tokenId), spender(results)));
    });

    operators?.forEach(({ spender, approved }) => {
      const asset: Asset<'collection'> = { kind: 'collection', address: token.address, label: token.label };
      changes.push(getOperatorApproval(asset, spender, approved(results)));
    });

    return changes;
  };
}

// ============ Permission Interpretation ====================================== //

function getAllowanceChange(
  asset: Asset<'token'>,
  spender: Address.Address,
  before: bigint | null,
  after: bigint | null,
  decimals: number | null
): Effect | null {
  if (before === null || after === null) return { action: 'unavailable', subject: 'approval', asset, spender };
  if (after === before) return null;

  if (after === 0n) return { action: 'revoke', asset, spender };
  if (after < before) return { action: 'reduceApproval', asset, spender, quantity: formatAmount(after, decimals) };

  return { action: 'approve', asset, spender, quantity: after === MAX_ALLOWANCE ? 'unlimited' : formatAmount(after, decimals) };
}

function getNftApproval(asset: Asset<'nft'>, spender: Address.Address | null): Effect {
  if (spender === null) return { action: 'unavailable', subject: 'approval', asset, spender };
  if (Address.isEqual(spender, ZERO_ADDRESS)) return { action: 'revoke', asset, spender: null };

  return { action: 'approve', asset, spender, quantity: { value: '1', unit: 'token' } };
}

function getOperatorApproval(asset: Asset<'collection'>, spender: Address.Address, approved: boolean | null): Effect {
  if (approved === null) return { action: 'unavailable', subject: 'approval', asset, spender };
  if (!approved) return { action: 'revoke', asset, spender };

  return { action: 'approve', asset, spender, quantity: 'all' };
}

// ============ Allowance Reads ================================================ //

function decodeAllowance(result: ContractResult): bigint | null {
  return decodeValue(ALLOWANCE, result);
}

function decodeInitialAllowance(result: ContractResult): bigint | null {
  return result.exists ? decodeAllowance(result) : 0n;
}
