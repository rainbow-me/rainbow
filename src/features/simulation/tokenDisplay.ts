import type { Address } from 'ox/Address';
import * as Value from 'ox/Value';

import type { Amount } from './types';

const MAX_SYMBOL_LENGTH = 24;
const SYMBOL_SEPARATOR = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\s\u2800]/u;

/**
 * Bounds token symbols and falls back to the contract address when no visible characters remain.
 */
export function displaySymbol(symbol: string | null, address: Address): string {
  let label = '';
  let length = 0;
  let separator = '';

  for (const character of symbol ?? '') {
    if (SYMBOL_SEPARATOR.test(character)) {
      separator = label ? ' ' : '';
      continue;
    }

    length += separator.length + 1;
    if (length > MAX_SYMBOL_LENGTH) return `${label}…`;
    label += separator + character;
    separator = '';
  }

  return label || address;
}

/**
 * Keeps the exact base-unit quantity when the token's decimal scale is unknown.
 */
export function formatAmount(value: bigint, decimals: number | null): Amount {
  return decimals === null ? { value: value.toString(), unit: 'base' } : { value: Value.format(value, decimals), unit: 'token' };
}
