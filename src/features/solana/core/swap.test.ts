import { describe, expect, it } from 'vitest';

import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';

import { toRouteAsset, validateSwapReview, type SwapReview } from './swap';

function trade(
  inputAsset: SwapReview['inputAsset'] = TEST_SWAP_ASSETS['base-eth'],
  outputAsset: SwapReview['outputAsset'] = TEST_SWAP_ASSETS.bonk
): SwapReview {
  return {
    inputAsset,
    outputAsset,
    input: 123n,
    requestedGasless: true,
    prepared: {
      kind: 'route.managed',
      executionId: `0x${'01'.repeat(32)}`,
      review: {
        inputAmount: 123n,
        gasless: true,
        sponsorship: 'full',
        expiresAt: BigInt(Math.floor(Date.now() / 1000) + 60),
        output: { asset: toRouteAsset(outputAsset), decimals: outputAsset.decimals, amount: 200n, minimumAmount: 190n },
      },
    },
  } as SwapReview;
}

describe('normal Solana swap constraints', () => {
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
  it('rejects changed output identities, decimals, amounts, unrequested network fees and expired quotes', () => {
    const valid = trade();
    expect(() => validateSwapReview({ ...valid, input: 0n })).toThrow();
    for (const change of [
      { inputAmount: 124n },
      { gasless: false },
      { expiresAt: 1n },
      { output: { ...valid.prepared.review.output, asset: toRouteAsset(TEST_SWAP_ASSETS.usdc) } },
      { output: { ...valid.prepared.review.output, asset: { ...toRouteAsset(TEST_SWAP_ASSETS.bonk), cluster: 'devnet' } } },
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

it.each(['full', 'partial', 'none'] as const)(
  'accepts %s sponsorship, and a network fee only when gasless was not requested',
  sponsorship => {
    const valid = trade();
    const withGasless = (gasless: boolean, requestedGasless: boolean) =>
      ({
        ...valid,
        requestedGasless,
        prepared: { ...valid.prepared, review: { ...valid.prepared.review, sponsorship, gasless } },
      }) as SwapReview;
    expect(() => validateSwapReview(withGasless(true, true))).not.toThrow();
    expect(() => validateSwapReview(withGasless(true, false))).not.toThrow();
    expect(() => validateSwapReview(withGasless(false, false))).not.toThrow();
    expect(() => validateSwapReview(withGasless(false, true))).toThrow('unexpected network fee');
  }
);

it('validates EVM output chain, kind and address, independently of display IDs', () => {
  const valid = trade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS['base-usdc']);
  for (const asset of [
    toRouteAsset(TEST_SWAP_ASSETS['base-eth']),
    { ...toRouteAsset(TEST_SWAP_ASSETS['base-usdc']), chainId: 1 },
    { ...toRouteAsset(TEST_SWAP_ASSETS['base-usdc']), address: '0x0000000000000000000000000000000000000001' },
  ]) {
    expect(() =>
      validateSwapReview({
        ...valid,
        prepared: { ...valid.prepared, review: { ...valid.prepared.review, output: { ...valid.prepared.review.output, asset } } },
      } as SwapReview)
    ).toThrow();
  }
  expect(() =>
    validateSwapReview(trade(TEST_SWAP_ASSETS['base-eth'], { ...TEST_SWAP_ASSETS['base-eth'], uniqueId: 'another-display-id' }))
  ).toThrow();
});

// Other tests build expected routes with toRouteAsset, so check it here against literal values.
it.each([
  ['base-eth', { location: 'evm', kind: 'native', chainId: 8453 }],
  ['mainnet-eth', { location: 'evm', kind: 'native', chainId: 1 }],
  ['base-usdc', { location: 'evm', kind: 'erc20', chainId: 8453, address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' }],
  ['sol', { location: 'solana', kind: 'native', cluster: 'mainnet' }],
  ['usdc', { location: 'solana', kind: 'token', cluster: 'mainnet', address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' }],
  ['bonk', { location: 'solana', kind: 'token', cluster: 'mainnet', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' }],
] as const)('converts %s to its route asset', (asset, expected) => {
  expect(toRouteAsset(TEST_SWAP_ASSETS[asset])).toEqual(expected);
});
