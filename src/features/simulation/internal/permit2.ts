import * as Abi from 'ox/Abi';
import * as AbiEvent from 'ox/AbiEvent';
import * as AbiFunction from 'ox/AbiFunction';
import { isEqual, type Address } from 'ox/Address';

import { getPermit2Limit } from '../permit2';
import { addRead, decodeValue, type ContractResult, type StateQueries } from './contractReader';
import type { TokenEffectReader } from './tokenMetadata';
import type { EventLog } from './transactionLogs';

/** Wallet-owned permission slots identified at a candidate deployment. */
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
 * Identifies a wallet-owned allowance touched at the candidate emitter.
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
 * Compares effective limits at the execution timestamp. Expiry and amount can
 * change independently, so neither an increase nor a reduction describes every update.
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

    effects.push((results, { asset, decimals }) => {
      const prior = before(results);
      const next = after(results);
      if (!prior || !next) return { action: 'unavailable', subject: 'approval', via: 'permit2', asset, spender };

      const [initialAmount, initialExpiry] = prior;
      const [finalAmount, finalExpiry] = next;
      const initial = initialExpiry < results.timestamp ? 0n : initialAmount;
      const final = finalExpiry < results.timestamp ? 0n : finalAmount;
      if (initial === final && (final === 0n || initialExpiry === finalExpiry)) return null;
      if (final === 0n) return { action: 'revoke', via: 'permit2', asset, spender };

      const { quantity, expiresAt } = getPermit2Limit(final, finalExpiry, decimals);
      if (quantity !== 'unlimited' && final < initial && finalExpiry <= initialExpiry) {
        return { action: 'reduceApproval', via: 'permit2', asset, spender, quantity, expiresAt };
      }

      return { action: 'approve', via: 'permit2', asset, spender, quantity, expiresAt };
    });
  }
}

function decodeAllowance(result: ContractResult): Allowance | null {
  return decodeValue(ALLOWANCE, result);
}
