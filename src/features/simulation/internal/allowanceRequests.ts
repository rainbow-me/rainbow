import * as Abi from 'ox/Abi';
import * as AbiFunction from 'ox/AbiFunction';
import { isEqual, type Address } from 'ox/Address';
import * as Hex from 'ox/Hex';

/** A replacement spending limit or a change relative to the initial allowance. */
export type AllowanceRequest = { limit: bigint } | { delta: bigint };

const SELECTOR_SIZE = 4;

const ALLOWANCE_METHODS = new Map(
  Abi.from([
    'function approve(address spender, uint256 amount)',
    'function increaseAllowance(address spender, uint256 amount)',
    'function decreaseAllowance(address spender, uint256 amount)',
    'function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)',
  ]).map(fn => [AbiFunction.getSelector(fn).toLowerCase(), fn])
);

/**
 * Combines edits to one spender's allowance in execution order. An absolute
 * limit replaces earlier edits; relative changes adjust the limit in force.
 */
export function recordAllowanceRequest(allowances: Map<Address, AllowanceRequest | undefined>, wallet: Address, data: Hex.Hex): void {
  const request = decodeAllowanceRequest(wallet, data);
  if (!request || !allowances.has(request.spender)) return;

  const { spender, change } = request;
  const previous = allowances.get(spender);

  if (!previous || 'limit' in change) allowances.set(spender, change);
  else if ('limit' in previous) previous.limit += change.delta;
  else previous.delta += change.delta;
}

function decodeAllowanceRequest(wallet: Address, data: Hex.Hex): { spender: Address; change: AllowanceRequest } | null {
  if (Hex.size(data) < SELECTOR_SIZE) return null;

  const selector = Hex.slice(data, 0, SELECTOR_SIZE).toLowerCase();
  const method = ALLOWANCE_METHODS.get(selector);
  if (!method) return null;

  try {
    if (method.name === 'permit') {
      const [owner, spender, limit] = AbiFunction.decodeData(method, data);
      return isEqual(owner, wallet) ? { spender, change: { limit } } : null;
    }

    const [spender, amount] = AbiFunction.decodeData(method, data);
    if (method.name === 'approve') return { spender, change: { limit: amount } };

    const delta = method.name === 'increaseAllowance' ? amount : -amount;
    return { spender, change: { delta } };
  } catch {
    return null;
  }
}
