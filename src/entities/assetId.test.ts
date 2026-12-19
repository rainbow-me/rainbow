import { expect, it } from 'vitest';

import { getUniqueId } from '@/entities/assetId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
it('creates canonical EVM IDs while preserving Solana casing', () => {
  expect(getUniqueId(mint, SOLANA_CHAIN_ID)).toBe(`${mint}_1399811149`);
  expect(getUniqueId('0xAbC', 8453)).toBe('0xabc_8453');
});

it('keeps native EVM identities and distinct Solana addresses distinct', () => {
  expect(getUniqueId('eth', 1)).toBe('eth_1');
  expect(getUniqueId(mint, SOLANA_CHAIN_ID)).not.toBe(getUniqueId(mint.toLowerCase(), SOLANA_CHAIN_ID));
});
