import * as Abi from 'ox/Abi';
import * as AbiEvent from 'ox/AbiEvent';
import * as AbiFunction from 'ox/AbiFunction';
import { isEqual, type Address } from 'ox/Address';

import { getPermit2Expiry, getPermit2Limit } from '../permit2';
import { formatAmount } from '../tokenDisplay';
import type { Permit2AllowanceEffect } from '../types';
import { addRead, decodeValue, type ContractResult, type StateQueries } from './contractReader';
import type { TokenEffectReader, TokenMetadata } from './tokenMetadata';
import type { EventLog } from './transactionLogs';

/** The expected Permit2 address and the spenders to check for one token. */
export type Permit2Activity = { address: Address; spenders: Set<Address> };

type Allowance = readonly [amount: bigint, expiration: number, nonce: number];

const ALLOWANCE_EVENTS = Abi.from([
  'event Approval(address indexed owner, address indexed token, address indexed spender, uint160 amount, uint48 expiration)',
  'event Permit(address indexed owner, address indexed token, address indexed spender, uint160 amount, uint48 expiration, uint48 nonce)',
  'event Lockdown(address indexed owner, address token, address spender)',
]);

const ALLOWANCE = AbiFunction.from(
  'function allowance(address owner, address token, address spender) view returns (uint160 amount, uint48 expiration, uint48 nonce)'
);

/**
 * Returns the token and spender if the event comes from `deployment`
 * and names `wallet` as the allowance owner.
 */
export function readPermit2Event(log: EventLog, deployment: Address, wallet: Address): { token: Address; spender: Address } | null {
  if (!isEqual(log.address, deployment)) return null;

  try {
    const event = AbiEvent.decode(ALLOWANCE_EVENTS, log.topics[0], log);
    return isEqual(event.owner, wallet) ? event : null;
  } catch {
    return null;
  }
}

/**
 * Queues reads of each spender's allowance before and after the transaction.
 */
export function preparePermit2Changes(
  activity: Permit2Activity,
  wallet: Address,
  token: Address,
  queries: StateQueries,
  effects: TokenEffectReader[]
): void {
  for (const spender of activity.spenders) {
    const query = { target: activity.address, data: AbiFunction.encodeData(ALLOWANCE, [wallet, token, spender]) };
    const before = addRead(queries, 'before', query, decodeAllowance);
    const after = addRead(queries, 'after', query, decodeAllowance);

    effects.push((results, metadata) => getPermit2AllowanceChange(metadata, spender, before(results), after(results), results.timestamp));
  }
}

function getPermit2AllowanceChange(
  { asset, decimals }: TokenMetadata,
  spender: Address,
  before: Allowance | null,
  after: Allowance | null,
  timestamp: bigint
): Permit2AllowanceEffect | null {
  if (before === null || after === null) return { action: 'unavailable', subject: 'approval', via: 'permit2', asset, spender };

  const [previousAmount, previousExpiry] = before;
  const [amount, expiry] = after;
  if (amount === previousAmount && expiry === previousExpiry) return null;

  if (amount === 0n || expiry < timestamp) {
    const wasActive = previousAmount > 0n && previousExpiry >= timestamp;
    return wasActive ? { action: 'revoke', via: 'permit2', asset, spender } : null;
  }

  if (amount < previousAmount && expiry <= previousExpiry) {
    const expiresAt = getPermit2Expiry(expiry);
    return { action: 'reduceApproval', via: 'permit2', asset, spender, quantity: formatAmount(amount, decimals), expiresAt };
  }

  return { action: 'approve', via: 'permit2', asset, spender, ...getPermit2Limit(amount, expiry, decimals) };
}

function decodeAllowance(result: ContractResult): Allowance | null {
  return decodeValue(ALLOWANCE, result);
}
