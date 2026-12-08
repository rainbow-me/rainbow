import * as AbiConstructor from 'ox/AbiConstructor';
import * as AbiError from 'ox/AbiError';
import * as AbiFunction from 'ox/AbiFunction';
import type { Address } from 'ox/Address';
import type { Hex } from 'ox/Hex';
import type { TransactionRequest } from 'ox/TransactionRequest';

import { contractReaderBytecode } from './contractReaderBytecode';

export type ContractQuery = { target: Address; data: Hex };
export type ContractResult = { exists: boolean; success: boolean; data: Hex };
export type StateQueries = { before: ContractQuery[]; after: ContractQuery[] };

/** Before and after reads share the simulated block’s Unix timestamp in seconds. */
export type StateResults = { timestamp: bigint; before: readonly ContractResult[]; after: readonly ContractResult[] };

const CONSTRUCTOR = AbiConstructor.from('constructor((address target, bytes data)[] queries)');
const RESULTS = AbiError.from('error ReadResults((bool exists, bool success, bytes data)[] results)');

/**
 * Appends a query and binds its decoder to that result's position.
 */
export function addRead<T>(
  queries: StateQueries,
  state: 'before' | 'after',
  query: ContractQuery,
  decode: (result: ContractResult) => T
): (results: StateResults) => T {
  const index = queries[state].length;
  queries[state].push(query);

  return results => {
    const result = results[state][index];
    if (!result) throw new Error('Simulation omitted a read result');
    return decode(result);
  };
}

/**
 * Unavailable or undecodable getter values remain unknown.
 */
export function decodeValue<const Fn extends AbiFunction.AbiFunction>(fn: Fn, result: ContractResult) {
  if (!result.exists || !result.success) return null;

  try {
    return AbiFunction.decodeResult(fn, result.data);
  } catch {
    return null;
  }
}

/**
 * Final-state reads must follow the original transaction.
 * Reverted creation still advances its sender's nonce.
 */
export function createReaderCall(from: Address, queries: readonly ContractQuery[]): TransactionRequest {
  return { from, data: AbiConstructor.encode(CONSTRUCTOR, { bytecode: contractReaderBytecode, args: [queries] }) };
}

/**
 * Decodes the reader’s revert data in query order.
 * Throws unless there is one result per query.
 */
export function decodeReaderResult(data: Hex, count: number): readonly ContractResult[] {
  const results = AbiError.decode(RESULTS, data);
  if (results.length === count) return results;

  throw new Error('Simulation returned an incomplete read batch');
}
