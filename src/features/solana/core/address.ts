import { base58 } from '@scure/base';
import { isAddress, type Address } from '@solana/addresses';

import { RainbowError } from '@/logger';

/** A Solana address is a base58-encoded 32-byte value; wallet addresses are Ed25519 public keys. */
export const SOLANA_ADDRESS_BYTE_LENGTH = 32;

export type SolanaAddress = Address;
export const isSolanaAddress = isAddress;

/**
 * Decodes base58, returning `null` for any input the encoding does not admit.
 * Leading `1`s decode to leading zero bytes.
 *
 * **Decoding is quadratic in the input length**, and that is a property of base58
 * rather than of this wrapper or of any particular library: 58 is not a power of
 * 256, so each input character has to be carried across every digit accumulated so
 * far. A 100,000-character string costs seconds of blocked JavaScript thread. Bound
 * the length before decoding anything a user can paste; `isSolanaAddress` does.
 */
export function base58Decode(value: string): Uint8Array | null {
  if (value.length === 0) return null;

  try {
    return base58.decode(value);
  } catch {
    return null;
  }
}

/** Encodes bytes as base58. Leading zero bytes encode to leading `1`s. */
export function base58Encode(bytes: Uint8Array): string {
  return base58.encode(bytes);
}

/**
 * Returns a validated `SolanaAddress` or throws an error with the provided message.
 */
export function requireSolanaAddress(value: string | null | undefined, errorMessage: string): SolanaAddress {
  if (!value || !isSolanaAddress(value)) throw new RainbowError(errorMessage);
  return value;
}
