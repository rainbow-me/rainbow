import { describe, expect, it } from 'vitest';

import { NATIVE_SOL_ADDRESS, WRAPPED_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import { SOLANA_MAINNET_CHAIN } from '@/features/solana/core/chainId';
import { toRouteAsset, validateSwapReview, type SwapReview } from '@/features/solana/core/swap';
import {
  toSearchAssetDeployments,
  toSwapSearchAssetDeployments,
  type TokenSearchItem,
  type TokenSearchToken,
} from '@/features/token-search/core/tokenSearch';

const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
function token(overrides: Partial<TokenSearchToken> = {}): TokenSearchItem {
  return {
    id: 'jup',
    token: {
      name: 'Jupiter',
      symbol: 'JUP',
      iconUrl: 'https://example.com/jup.png',
      verification: 'VERIFICATION_STATUS_UNVERIFIED',
      risk: { level: 'RISK_LEVEL_CAUTION' },
      instances: [{ assetId: `${SOLANA_MAINNET_CHAIN}/token:${mint}`, decimals: 6 }],
      ...overrides,
    },
  };
}
function parse(items: TokenSearchItem[]) {
  return items.flatMap(item => toSwapSearchAssetDeployments(item, {}, true));
}

describe('Solana search results', () => {
  it('keeps arbitrary unverified tokens, mint case, decimals and backend icons, and removes duplicate deployments', () => {
    const instance = { assetId: `${SOLANA_MAINNET_CHAIN}/token:${mint}`, decimals: 6 };
    const results = parse([token({ instances: [instance, instance] })]);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      address: mint,
      decimals: 6,
      symbol: 'JUP',
      isVerified: false,
      icon_url: 'https://example.com/jup.png',
      isNativeAsset: false,
    });
  });
  it('keeps native SOL distinct from wrapped SOL and uses the native decimals', () => {
    const results = parse([
      token({ instances: [{ assetId: `${SOLANA_MAINNET_CHAIN}/native:${NATIVE_SOL_ADDRESS}` }] }),
      token({ instances: [{ assetId: `${SOLANA_MAINNET_CHAIN}/token:${WRAPPED_SOL_ADDRESS}`, decimals: 9 }] }),
    ]);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ address: NATIVE_SOL_ADDRESS, decimals: 9, isNativeAsset: true });
    expect(results[1]).toMatchObject({ address: WRAPPED_SOL_ADDRESS, isNativeAsset: false });
  });
  it.each([TEST_SWAP_ASSETS.usdc, TEST_SWAP_ASSETS.bonk])('keeps the backend identity and metadata for $symbol', fixture => {
    const mint = fixture.address;
    const [asset] = parse([
      token({ symbol: fixture.symbol, instances: [{ assetId: `${SOLANA_MAINNET_CHAIN}/token:${mint}`, decimals: fixture.decimals }] }),
    ]);
    expect(asset).toMatchObject({ address: mint, name: 'Jupiter', icon_url: 'https://example.com/jup.png', decimals: fixture.decimals });
  });
  it('keeps zero-decimal tokens usable', () => {
    const [asset] = parse([token({ instances: [{ assetId: `${SOLANA_MAINNET_CHAIN}/token:${mint}` }] })]);
    expect(asset.decimals).toBe(0);
  });
  it('excludes scams, high-risk tokens, wrong networks and invalid identities or precision', () => {
    expect(
      parse([
        token({ verification: 'VERIFICATION_STATUS_SCAM' }),
        token({ risk: { level: 'RISK_LEVEL_HIGH' } }),
        token({ symbol: '' }),
        ...[
          'eip155:8453/erc20:0x1234',
          `${SOLANA_MAINNET_CHAIN}/token`,
          `${SOLANA_MAINNET_CHAIN}/token:`,
          `solana:devnet/token:${mint}`,
          `${SOLANA_MAINNET_CHAIN}/native:${mint}`,
          `${SOLANA_MAINNET_CHAIN}/token:invalid`,
          `${SOLANA_MAINNET_CHAIN}/token:${mint}:extra`,
        ].map(assetId => token({ instances: [{ assetId, decimals: 6 }] })),
        ...[-1, 1.5, 256, NaN].map(decimals => token({ instances: [{ assetId: `${SOLANA_MAINNET_CHAIN}/token:${mint}`, decimals }] })),
      ])
    ).toEqual([]);
  });
  it('validates an arbitrary output mint and decimals again before submission', () => {
    const [selected] = parse([token()]);
    const asset = selected;
    const trade = {
      inputAsset: TEST_SWAP_ASSETS['base-eth'],
      outputAsset: asset,
      input: 1n,
      prepared: {
        review: {
          inputAmount: 1n,
          sponsorship: 'full',
          gasless: true,
          expiresAt: BigInt(Math.floor(Date.now() / 1000) + 60),
          output: { asset: toRouteAsset(asset), decimals: 6, amount: 10n, minimumAmount: 9n },
        },
      },
    } as SwapReview;
    expect(() => validateSwapReview(trade)).not.toThrow();
    const changed = {
      ...trade,
      prepared: {
        ...trade.prepared,
        review: { ...trade.prepared.review, output: { ...trade.prepared.review.output, asset: toRouteAsset(TEST_SWAP_ASSETS.bonk) } },
      },
    };
    expect(() => validateSwapReview(changed)).toThrow('expected output');
  });
});

it.each([undefined, { primary: '#9945FF', fallback: '#2775CA' }, { fallback: '#2775CA' }])(
  'preserves supplied Solana search colors %j',
  colors => {
    expect(parse([token({ colors })])[0].colors).toEqual(colors);
  }
);

it('shares mixed-chain deployments in backend order without enabling Solana in Discover', () => {
  const evmAddress = '0x0000000000000000000000000000000000000001';
  const nativeAssets = { 1: { address: 'eth' as const, decimals: 18 } };
  const item = token({
    instances: [
      { assetId: `${SOLANA_MAINNET_CHAIN}/token:${mint}`, decimals: 6 },
      { assetId: `eip155:1/erc20:${evmAddress}`, decimals: 18 },
    ],
  });
  const rows = toSwapSearchAssetDeployments(item, nativeAssets, true);
  expect(rows.map(asset => asset.address)).toEqual([mint, evmAddress]);
  for (const row of rows)
    expect(row.networks).toEqual({
      1: { address: evmAddress, decimals: 18 },
      1399811149: { address: mint, decimals: 6 },
    });
  expect(toSwapSearchAssetDeployments(item, nativeAssets, false).map(asset => asset.address)).toEqual([evmAddress]);
  expect(
    toSearchAssetDeployments({ sections: [{ type: 'SECTION_TYPE_TOKENS', items: [item] }] }, nativeAssets).map(asset => asset.address)
  ).toEqual([evmAddress]);
});
