import { describe, expect, it } from 'vitest';

import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';

import { swapInputAmount, swapMaxAmount, validateSwapReview, type SwapReview } from './swap';

function trade(
  inputAsset: SwapReview['inputAsset'] = TEST_SWAP_ASSETS['base-eth'],
  outputAsset: SwapReview['outputAsset'] = TEST_SWAP_ASSETS.bonk
): SwapReview {
  return {
    inputAsset,
    outputAsset,
    input: 123n,
    prepared: {
      kind: 'route.managed',
      executionId: `0x${'01'.repeat(32)}`,
      review: {
        inputAmount: 123n,
        gasless: inputAsset.chain === 'evm',
        sponsorship: 'full',
        expiresAt: BigInt(Math.floor(Date.now() / 1000) + 60),
        output: { asset: outputAsset.asset, decimals: outputAsset.decimals, amount: 200n, minimumAmount: 190n },
      },
    },
  } as SwapReview;
}

describe('normal Solana swap constraints', () => {
  it('parses exact base units without rounding or float conversion', () => {
    expect(swapInputAmount('0.000000000000000001', TEST_SWAP_ASSETS['base-eth'])).toBe(1n);
    expect(swapInputAmount('415600.12345', TEST_SWAP_ASSETS['bonk'])).toBe(41560012345n);
    expect(swapInputAmount('1.', TEST_SWAP_ASSETS['sol'])).toBe(1000000000n);
    for (const amount of ['0', '-1', 'NaN', '1e5', '.5', '1.0000001', ' 1', '18446744073709551616'])
      expect(() => swapInputAmount(amount, TEST_SWAP_ASSETS['usdc'])).toThrow();
  });
  it('uses the full balance for sponsored swaps', () => {
    expect(swapMaxAmount(TEST_SWAP_ASSETS['sol'], 0n)).toBe('0');
    expect(swapMaxAmount(TEST_SWAP_ASSETS['sol'], 3000000n)).toBe('0.003');
    expect(swapMaxAmount(TEST_SWAP_ASSETS['bonk'], 123456n)).toBe('1.23456');
    expect(swapMaxAmount(TEST_SWAP_ASSETS['base-eth'], 1n)).toBe('0.000000000000000001');
  });
  it('accepts all distinct supported pairs and rejects identity swaps', () => {
    for (const input of Object.values(TEST_SWAP_ASSETS))
      for (const output of Object.values(TEST_SWAP_ASSETS)) {
        if (input === output) continue;
        expect(() => validateSwapReview(trade(input, output))).not.toThrow();
      }
  });
  it.each(Object.values(TEST_SWAP_ASSETS))('rejects %s identity swaps', asset => {
    expect(() => validateSwapReview(trade(asset, asset))).toThrow();
  });
  it('rejects changed output identities, decimals, amounts, sponsorship and expired quotes', () => {
    const valid = trade();
    expect(() => validateSwapReview({ ...valid, input: 0n })).toThrow();
    for (const change of [
      { inputAmount: 124n },
      { gasless: false },
      { sponsorship: 'partial' },
      { sponsorship: 'none' },
      { expiresAt: 1n },
      { output: { ...valid.prepared.review.output, asset: TEST_SWAP_ASSETS.usdc.asset } },
      { output: { ...valid.prepared.review.output, asset: { ...TEST_SWAP_ASSETS.bonk.asset, cluster: 'devnet' } } },
      { output: { ...valid.prepared.review.output, decimals: 6 } },
      { output: { ...valid.prepared.review.output, amount: 0n } },
      { output: { ...valid.prepared.review.output, minimumAmount: undefined } },
      { output: { ...valid.prepared.review.output, minimumAmount: 0n } },
      { output: { ...valid.prepared.review.output, minimumAmount: 201n } },
    ])
      expect(() =>
        validateSwapReview({ ...valid, prepared: { ...valid.prepared, review: { ...valid.prepared.review, ...change } } } as SwapReview)
      ).toThrow();
  });
});

it('validates EVM output chain, kind and address, independently of display IDs', () => {
  const valid = trade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS['base-usdc']);
  for (const asset of [
    TEST_SWAP_ASSETS['base-eth'].asset,
    { ...TEST_SWAP_ASSETS['base-usdc'].asset, chainId: 1 },
    { ...TEST_SWAP_ASSETS['base-usdc'].asset, address: '0x0000000000000000000000000000000000000001' },
  ]) {
    expect(() =>
      validateSwapReview({
        ...valid,
        prepared: { ...valid.prepared, review: { ...valid.prepared.review, output: { ...valid.prepared.review.output, asset } } },
      } as SwapReview)
    ).toThrow();
  }
  expect(() =>
    validateSwapReview(trade(TEST_SWAP_ASSETS['base-eth'], { ...TEST_SWAP_ASSETS['base-eth'], id: 'another-display-id' }))
  ).toThrow();
});
