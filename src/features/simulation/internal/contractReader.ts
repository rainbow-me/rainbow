import * as AbiConstructor from 'ox/AbiConstructor';
import * as AbiError from 'ox/AbiError';
import * as AbiFunction from 'ox/AbiFunction';
import type { Address } from 'ox/Address';
import { size, type Hex } from 'ox/Hex';

import { contractReaderBytecode } from './contractReaderBytecode';

export type ContractQuery = { target: Address; data: Hex };
export type ContractResult = { exists: boolean; success: boolean; data: Hex };
export type StateQueries = { before: ContractQuery[]; after: ContractQuery[] };

/** Before and after reads share the simulated block’s Unix timestamp in seconds. */
export type StateResults = { timestamp: bigint; before: readonly ContractResult[]; after: readonly ContractResult[] };

type ReaderBatch = { data: Hex; queryCount: number };

const WORD_BYTES = 32;

/**
 * EIP-3860 limits the bytecode and constructor arguments together.
 * The query array starts with two words: its offset and length.
 */
const MAX_ARGUMENT_BYTES = 49_152 - size(contractReaderBytecode);
const MAX_QUERY_WORDS = Math.floor(MAX_ARGUMENT_BYTES / WORD_BYTES) - 2;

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
 * Packs queries in order without exceeding the initcode limit. Each query
 * adds four ABI words (tuple offset, target, data offset and data length)
 * plus its calldata rounded up to a whole word.
 */
export function encodeReaderBatches(queries: readonly ContractQuery[]): ReaderBatch[] {
  const batches: ReaderBatch[] = [];
  let start = 0;
  let remaining = MAX_QUERY_WORDS;

  for (let i = 0; i < queries.length; i += 1) {
    const words = 4 + Math.ceil(size(queries[i].data) / WORD_BYTES);
    if (words > MAX_QUERY_WORDS) throw new Error('Query exceeds the reader initcode limit');

    if (words > remaining) {
      batches.push(encodeBatch(queries.slice(start, i)));
      start = i;
      remaining = MAX_QUERY_WORDS;
    }

    remaining -= words;
  }

  if (start < queries.length) {
    batches.push(encodeBatch(start === 0 ? queries : queries.slice(start)));
  }

  return batches;
}

function encodeBatch(queries: readonly ContractQuery[]): ReaderBatch {
  const data = AbiConstructor.encode(CONSTRUCTOR, { bytecode: contractReaderBytecode, args: [queries] });
  return { data, queryCount: queries.length };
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
