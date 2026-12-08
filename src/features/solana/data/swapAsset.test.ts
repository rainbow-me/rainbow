import { expect, it } from 'vitest';

import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { toSwapFavoriteAsset } from './swapAsset';

it('retains the selected deployment and mainnet mapping for EVM', () => {
  const token = { ...TEST_SWAP_ASSETS['base-usdc'], mainnetAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as const };
  expect(toSwapFavoriteAsset(token)).toMatchObject({
    address: token.asset.address,
    chainId: 8453,
    mainnetAddress: token.mainnetAddress,
    decimals: token.decimals,
  });
});
it('preserves Solana mint case and metadata', () => {
  const token = TEST_SWAP_ASSETS.bonk;
  expect(toSwapFavoriteAsset(token)).toMatchObject({
    address: token.asset.address,
    chainId: SOLANA_CHAIN_ID,
    name: token.name,
    symbol: token.symbol,
    decimals: token.decimals,
  });
});
it('uses native identities without confusing SOL and wrapped SOL', () => {
  expect(toSwapFavoriteAsset(TEST_SWAP_ASSETS.sol)).toMatchObject({
    address: 'So11111111111111111111111111111111111111111',
    isNativeAsset: true,
  });
  expect(toSwapFavoriteAsset(TEST_SWAP_ASSETS['base-eth'])).toMatchObject({ address: 'eth', chainId: 8453, isNativeAsset: true });
});
