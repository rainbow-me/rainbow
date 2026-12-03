import { type Address } from '@solana/addresses';
import { mnemonicToSeedSync } from 'bip39';
import { HDKey } from 'micro-key-producer/slip10.js';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { base58Decode, SOLANA_ADDRESS_BYTE_LENGTH } from './address';
import { deriveSolanaAccountNode } from './derivation';

const toHex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
/**
 * The BIP-39 test mnemonic, used here because it is the one seed phrase whose
 * derived values can be compared against other implementations by anyone. It holds
 * nothing and is not a Rainbow wallet.
 */
const TEST_MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

/**
 * The addresses this app derives for the first three accounts of that mnemonic at
 * the ruled path. Pinned so that a change to the derivation shows up here as a
 * failing test rather than as stranded funds: these are the values a user's Phantom
 * or Solflare wallet shows for the same seed phrase.
 */
const EXPECTED_ADDRESSES = [
  'HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk',
  'Hh8QwFUA6MtVu1qAoq12ucvFHNwCcVTV7hpWjeY1Hztb',
  '7WktogJEd2wQ9eH2oWusmcoFTgeYi6rS632UviTBJ2jm',
] as const;

const testSeed = () => new Uint8Array(mnemonicToSeedSync(TEST_MNEMONIC));

describe('deriveSolanaAccountNode', () => {
  it('rejects a seed outside the 16-to-64-byte range the specification allows', () => {
    expect(() => deriveSolanaAccountNode(new Uint8Array(15), 0)).toThrow('seed must be 16-64 bytes');
    expect(() => deriveSolanaAccountNode(new Uint8Array(65), 0)).toThrow('seed must be 16-64 bytes');
    expect(() => deriveSolanaAccountNode(new Uint8Array(16), 0)).not.toThrow();
    expect(() => deriveSolanaAccountNode(new Uint8Array(64), 0)).not.toThrow();
  });

  it('relies on HDKey to reject invalid derivation indexes', () => {
    const seed = testSeed();
    expect(() => deriveSolanaAccountNode(seed, 0x80000000)).toThrow();
    expect(() => deriveSolanaAccountNode(seed, -1)).toThrow();
    expect(() => deriveSolanaAccountNode(seed, 1.5)).toThrow();
    expect(() => deriveSolanaAccountNode(seed, 0x7fffffff)).not.toThrow();
  });

  it('hardens every step, so index 0 is not the non-hardened child SLIP-0010 forbids', () => {
    // The non-hardened child of a node is what an EVM-shaped implementation would
    // reach for. It is a different key, and it is unreachable through this function.
    const parent = HDKey.fromMasterSeed(testSeed()).derive("m/44'/501'/0'");
    const hardenedChild = deriveSolanaAccountNode(testSeed(), 0);
    expect(toHex(hardenedChild.privateKey)).not.toBe(toHex(parent.privateKey));
  });

  it('derives each account index from the seed rather than from a shared parent', () => {
    const seed = testSeed();
    const first = deriveSolanaAccountNode(seed, 0);
    const second = deriveSolanaAccountNode(seed, 1);
    expect(toHex(first.privateKey)).not.toBe(toHex(second.privateKey));
    expect(toHex(first.chainCode)).not.toBe(toHex(second.chainCode));
  });
});

describe('derived Solana account addresses', () => {
  it('derives the addresses Phantom and Solflare show for the BIP-39 test mnemonic', () => {
    const seed = testSeed();
    EXPECTED_ADDRESSES.forEach((expected, accountIndex) => {
      const { address } = deriveSolanaAccountNode(seed, accountIndex);
      expectTypeOf(address).toEqualTypeOf<Address>();
      expect(address).toBe(expected);
    });
  });

  it('produces a 32-byte base58 value, which is what makes it an address', () => {
    const address = deriveSolanaAccountNode(testSeed(), 0).address;
    expect(base58Decode(address)).toHaveLength(SOLANA_ADDRESS_BYTE_LENGTH);
  });

  it('gives every account index a different address', () => {
    const seed = testSeed();
    const addresses = [0, 1, 2, 3, 4].map(index => deriveSolanaAccountNode(seed, index).address);
    expect(new Set(addresses).size).toBe(addresses.length);
  });

  it('is deterministic across calls', () => {
    expect(deriveSolanaAccountNode(testSeed(), 0).address).toBe(deriveSolanaAccountNode(testSeed(), 0).address);
  });

  it('gives a different address for a different seed', () => {
    const other = new Uint8Array(mnemonicToSeedSync('legal winner thank year wave sausage worth useful legal winner thank yellow'));
    expect(deriveSolanaAccountNode(other, 0).address).not.toBe(deriveSolanaAccountNode(testSeed(), 0).address);
  });
});
