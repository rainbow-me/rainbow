import * as AbiFunction from 'ox/AbiFunction';
import type { Address } from 'ox/Address';

import { displaySymbol } from '../tokenDisplay';
import type { Asset, Effect } from '../types';
import { addRead, decodeValue, type StateQueries, type StateResults } from './contractReader';

/** A token contract’s address, display label, and decimal scale for fungible amounts when known. */
export type TokenMetadata = { asset: Asset<'token'>; decimals: number | null };

/** Resolves one wallet effect after the batched reads and token metadata are available. */
export type TokenEffectReader = (results: StateResults, token: TokenMetadata) => Effect | null;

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

  return results => ({
    asset: { kind: 'token', address, label: displaySymbol(symbol(results), address) },
    decimals: decimals?.(results) ?? null,
  });
}

/**
 * Builds an NFT asset from its collection and token ID.
 * If the collection has no usable symbol, the label is `NFT #<id>`.
 */
export function getNftAsset({ address, label }: Asset<'token'>, tokenId: bigint): Asset<'nft'> {
  const id = tokenId.toString();
  return { kind: 'nft', address, tokenId: id, label: `${label === address ? 'NFT' : label} #${id}` };
}
