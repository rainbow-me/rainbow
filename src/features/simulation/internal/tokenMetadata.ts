import * as AbiFunction from 'ox/AbiFunction';
import type { Address } from 'ox/Address';
import * as Value from 'ox/Value';

import type { Amount, Asset } from '../types';
import { addRead, decodeValue, type StateQueries, type StateResults } from './contractReader';

export type TokenMetadata = { address: Address; label: string; decimals: number | null };

const SYMBOL = AbiFunction.from('function symbol() view returns (string)');
const DECIMALS = AbiFunction.from('function decimals() view returns (uint8)');
const SYMBOL_DATA = AbiFunction.encodeData(SYMBOL);
const DECIMALS_DATA = AbiFunction.encodeData(DECIMALS);

/**
 * Prepares the shared metadata reads and resolves display fallbacks once per contract.
 */
export function prepareTokenMetadata(queries: StateQueries, address: Address, fungible: boolean): (results: StateResults) => TokenMetadata {
  const symbol = addRead(queries, 'after', { target: address, data: SYMBOL_DATA }, result => decodeValue(SYMBOL, result));
  const decimals = fungible
    ? addRead(queries, 'after', { target: address, data: DECIMALS_DATA }, result => decodeValue(DECIMALS, result))
    : null;

  return results => ({ address, label: symbol(results) || address, decimals: decimals?.(results) ?? null });
}

export function formatAmount(value: bigint, decimals: number | null): Amount {
  return decimals === null ? { value: value.toString(), unit: 'base' } : { value: Value.format(value, decimals), unit: 'token' };
}

export function getNftAsset({ address, label }: TokenMetadata, tokenId: bigint): Asset<'nft'> {
  const id = tokenId.toString();
  return { kind: 'nft', address, tokenId: id, label: `${label} #${id}` };
}
