import { beforeEach, expect, it, vi } from 'vitest';

import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { useSdkSwapNetworkFee } from './useSdkSwapNetworkFee';

const state = vi.hoisted(() => ({
  inputAssetId: undefined as string | undefined,
  price: undefined as number | undefined,
  trade: null as unknown,
}));
vi.mock('@/__swaps__/screens/Swap/providers/swap-context', () => ({ useSwapContext: () => ({ sdk: { trade: state.trade } }) }));
vi.mock('@/features/currency/utils/nativeDisplay', () => ({ convertAmountToNativeDisplayWorklet: (amount: string) => `$${amount}` }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: (select: (s: unknown) => unknown) =>
    select({
      getChainsNativeAsset: () => ({
        1: { address: 'eth', symbol: 'ETH', decimals: 18 },
        8453: { address: 'eth', symbol: 'ETH', decimals: 18 },
        [SOLANA_CHAIN_ID]: { address: 'sol', symbol: 'SOL', decimals: 9 },
      }),
    }),
}));
vi.mock('@/languages', async () => ({ t: (key: string) => key, l: (await import('@/languages/en_US.json')).default.translation }));
vi.mock('@/resources/assets/assetBalance', () => ({ useAssetBalance: () => ({ nativePrice: state.price }) }));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({ userAssetsStoreManager: () => 'USD' }));
vi.mock('@/state/swaps/swapsStore', () => ({
  useSwapsStore: (select: (s: unknown) => unknown) => select({ inputAsset: { uniqueId: state.inputAssetId } }),
}));

function setTrade(
  input: 'mainnet-eth' | 'base-usdc' | 'sol',
  {
    estimatedNetworkFee = 0n,
    gasless = false,
    willDelegate = false,
  }: { estimatedNetworkFee?: bigint; gasless?: boolean; willDelegate?: boolean }
) {
  const inputAsset = TEST_SWAP_ASSETS[input];
  state.inputAssetId = inputAsset.uniqueId;
  state.trade = {
    sourceChain: input === 'sol' ? 'solana' : 'evm',
    inputAsset,
    // The most the wallet can pay is higher, and isn't what the fee shows.
    networkFee: estimatedNetworkFee * 2n,
    estimatedNetworkFee,
    willDelegate,
    prepared: { review: { gasless } },
  };
}

beforeEach(() => {
  state.inputAssetId = undefined;
  state.price = undefined;
  state.trade = null;
});

it.each([
  ['sol', 15_000n, undefined, '0.000015 SOL'],
  ['sol', 15_000n, 0, '0.000015 SOL'],
  ['sol', 15_000n, 100, '$0.0015'],
  ['mainnet-eth', 137_012_345_678_901n, undefined, '0.000137 ETH'],
  ['mainnet-eth', 137_012_345_678_901n, 2000, '$0.274024691357802'],
] as const)('shows the estimated %s fee of %s at a native price of %s', (input, estimatedNetworkFee, price, expected) => {
  state.price = price;
  setTrade(input, { estimatedNetworkFee });
  expect(useSdkSwapNetworkFee()).toEqual({ networkFee: expected, sponsored: false, willDelegate: false });
});

it.each(['base-usdc', 'sol'] as const)('shows a gasless %s swap as free', input => {
  setTrade(input, { gasless: true });
  expect(useSdkSwapNetworkFee()).toMatchObject({ networkFee: 'Free', sponsored: true });
});

it('shows an unknown fee without a quote for the selected token', () => {
  expect(useSdkSwapNetworkFee()).toMatchObject({ networkFee: '--', sponsored: false });
  setTrade('base-usdc', { gasless: true });
  state.inputAssetId = TEST_SWAP_ASSETS['mainnet-eth'].uniqueId;
  expect(useSdkSwapNetworkFee()).toMatchObject({ networkFee: '--', sponsored: false });
});

it('reports Smart Wallet activation from the quote', () => {
  setTrade('base-usdc', { willDelegate: true });
  expect(useSdkSwapNetworkFee().willDelegate).toBe(true);
});
