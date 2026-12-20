import * as AbiFunction from 'ox/AbiFunction';
import * as Address from 'ox/Address';

import { formatAmount } from '../tokenDisplay';
import type { Asset, Effect } from '../types';
import type { AllowanceRequest } from './allowanceRequests';
import { addRead, decodeValue, type ContractResult, type StateQueries } from './contractReader';
import { preparePermit2Changes } from './permit2';
import { getNftAsset, type TokenEffectReader, type TokenMetadata } from './tokenMetadata';
import type { TokenActivity } from './transactionLogs';

const ALLOWANCE = AbiFunction.from('function allowance(address owner, address spender) view returns (uint256)');
const GET_APPROVED = AbiFunction.from('function getApproved(uint256 tokenId) view returns (address)');
const IS_APPROVED_FOR_ALL = AbiFunction.from('function isApprovedForAll(address owner, address operator) view returns (bool)');

const MAX_ALLOWANCE = 2n ** 256n - 1n;
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

/**
 * Queues the reads needed to compare the wallet’s permissions before and after execution.
 */
export function prepareApprovalChanges(
  activity: TokenActivity,
  wallet: Address.Address,
  queries: StateQueries,
  effects: TokenEffectReader[]
): void {
  const target = activity.address;
  if (activity.permit2) preparePermit2Changes(activity.permit2, wallet, target, queries, effects);

  activity.allowances?.forEach((request, spender) => {
    const query = { target, data: AbiFunction.encodeData(ALLOWANCE, [wallet, spender]) };
    const before = addRead(queries, 'before', query, decodeInitialAllowance);
    const after = addRead(queries, 'after', query, decodeAllowance);

    effects.push((results, token) => getAllowanceChange(token, spender, request, before(results), after(results)));
  });

  activity.tokenApprovals?.forEach(id => {
    const query = { target, data: AbiFunction.encodeData(GET_APPROVED, [id]) };
    const received = activity.erc721Transfers?.has(id);
    const before = received ? undefined : addRead(queries, 'before', query, decodeInitialSpender);
    const after = addRead(queries, 'after', query, decodeSpender);

    effects.push((results, token) => getNftApproval(getNftAsset(token.asset, id), before ? before(results) : ZERO_ADDRESS, after(results)));
  });

  activity.operatorApprovals?.forEach(spender => {
    const query = { target, data: AbiFunction.encodeData(IS_APPROVED_FOR_ALL, [wallet, spender]) };
    const before = addRead(queries, 'before', query, decodeInitialOperator);
    const after = addRead(queries, 'after', query, decodeOperator);

    effects.push((results, { asset }) => getOperatorApproval({ ...asset, kind: 'collection' }, spender, before(results), after(results)));
  });
}

// ============ Permission Interpretation ====================================== //

function getAllowanceChange(
  { asset, decimals }: TokenMetadata,
  spender: Address.Address,
  request: AllowanceRequest | undefined,
  before: bigint | null,
  after: bigint | null
): Effect | null {
  if (before === null || after === null) return { action: 'unavailable', subject: 'approval', asset, spender };
  if (after === before) return null;

  if (after > before) {
    const quantity = after === MAX_ALLOWANCE ? 'unlimited' : formatAmount(after, decimals);
    return { action: 'approve', asset, spender, quantity };
  }

  if (!request) return null;

  const requestedLimit = 'limit' in request ? request.limit : before + request.delta;
  if (after !== requestedLimit) return null;

  if (after === 0n) return { action: 'revoke', asset, spender };
  return { action: 'reduceApproval', asset, spender, quantity: formatAmount(after, decimals) };
}

function getNftApproval(asset: Asset<'nft'>, before: Address.Address | null, spender: Address.Address | null): Effect | null {
  if (before === null || spender === null) return { action: 'unavailable', subject: 'approval', asset, spender: null };
  if (Address.isEqual(before, spender)) return null;
  if (Address.isEqual(spender, ZERO_ADDRESS)) return { action: 'revoke', asset, spender: null };

  return { action: 'approve', asset, spender, quantity: { value: '1', unit: 'token' } };
}

function getOperatorApproval(
  asset: Asset<'collection'>,
  spender: Address.Address,
  before: boolean | null,
  approved: boolean | null
): Effect | null {
  if (before === null || approved === null) return { action: 'unavailable', subject: 'approval', asset, spender };
  if (before === approved) return null;
  if (!approved) return { action: 'revoke', asset, spender };

  return { action: 'approve', asset, spender, quantity: 'all' };
}

// ============ Approval Reads ================================================= //

function decodeAllowance(result: ContractResult): bigint | null {
  return decodeValue(ALLOWANCE, result);
}

function decodeInitialAllowance(result: ContractResult): bigint | null {
  return result.exists ? decodeAllowance(result) : 0n;
}

function decodeSpender(result: ContractResult): Address.Address | null {
  return decodeValue(GET_APPROVED, result);
}

function decodeInitialSpender(result: ContractResult): Address.Address | null {
  return result.exists ? decodeSpender(result) : ZERO_ADDRESS;
}

function decodeOperator(result: ContractResult): boolean | null {
  return decodeValue(IS_APPROVED_FOR_ALL, result);
}

function decodeInitialOperator(result: ContractResult): boolean | null {
  return result.exists ? decodeOperator(result) : false;
}
