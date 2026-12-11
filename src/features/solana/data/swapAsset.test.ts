import { expect, it } from 'vitest';

import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { toRainbowToken } from './swapAsset';

it('retains the selected deployment and mainnet mapping for EVM', () => {
  const token = { ...TEST_SWAP_ASSETS['base-usdc'], mainnetAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as const };
  expect(toRainbowToken(token)).toMatchObject({
    address: token.asset.address,
    chainId: 8453,
    uniqueId: `${token.asset.address}_8453`,
    mainnetAddress: token.mainnetAddress,
    decimals: token.decimals,
  });
});
it('preserves Solana mint case and metadata', () => {
  const token = TEST_SWAP_ASSETS.bonk;
  expect(toRainbowToken(token)).toMatchObject({
    address: token.asset.address,
    chainId: SOLANA_CHAIN_ID,
    uniqueId: `${token.asset.address}_${SOLANA_CHAIN_ID}`,
    name: token.name,
    symbol: token.symbol,
    decimals: token.decimals,
  });
});
it('uses native identities without confusing SOL and wrapped SOL', () => {
  expect(toRainbowToken(TEST_SWAP_ASSETS.sol)).toMatchObject({
    address: 'So11111111111111111111111111111111111111111',
    isNativeAsset: true,
  });
  expect(toRainbowToken(TEST_SWAP_ASSETS['base-eth'])).toMatchObject({
    address: 'eth',
    chainId: 8453,
    isNativeAsset: true,
    uniqueId: 'eth_8453',
  });
});
