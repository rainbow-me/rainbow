import { afterEach, expect, it, vi } from 'vitest';

import { type ExtendedAnimatedAssetWithColors } from '@/__swaps__/types/assets';
import { ChainId } from '@/features/network/types/backendNetworks';

import { swapsStore } from './swapsStore';

vi.mock('@/features/config/stores/remoteConfig', () => import('@/features/config/stores/__mocks__/remoteConfig'));

vi.mock('@/__swaps__/screens/Swap/constants', () => ({ INITIAL_SLIDER_POSITION: 0.5 }));
vi.mock('@/__swaps__/utils/swaps', () => ({ clamp: vi.fn(), getDefaultSlippage: () => '1' }));

const address = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const colors = { light: '#123456', dark: '#123456' };
function asset(tokenAddress: string, chainId = ChainId.mainnet): ExtendedAnimatedAssetWithColors {
  return {
    address: tokenAddress as `0x${string}`,
    uniqueId: `${tokenAddress}_${chainId}`,
    chainId,
    chainName: 'mainnet',
    name: 'Token',
    symbol: 'TKN',
    decimals: 18,
    isNativeAsset: false,
    isVerified: true,
    isRainbowCurated: false,
    highLiquidity: true,
    networks: {},
    balance: { amount: '0', display: '0' },
    native: { balance: { amount: '0', display: '$0' } },
    color: colors,
    shadowColor: colors,
    mixedShadowColor: colors,
    textColor: colors,
    tintedBackgroundColor: colors,
    highContrastColor: colors,
    maxSwappableAmount: '0',
    nativePrice: undefined,
  };
}

afterEach(() => {
  swapsStore.setState({ recentSwaps: new Map(), latestSwapAt: new Map() });
});

it('replaces a saved checksummed recent swap without losing another entry in the three-slot list', () => {
  const old = asset(address);
  const second = asset('0x' + 'b'.repeat(40));
  const third = asset('0x' + 'c'.repeat(40));
  const otherChain = { ...asset(address, ChainId.base), swappedAt: 4 };
  swapsStore.setState({
    recentSwaps: new Map([
      [ChainId.mainnet, [old, second, third].map((entry, i) => ({ ...entry, swappedAt: i }))],
      [ChainId.base, [otherChain]],
    ]),
  });

  const normalized = asset(address.toLowerCase());
  swapsStore.getState().addRecentSwap(normalized);
  swapsStore.getState().addRecentSwap(normalized);

  expect(
    swapsStore
      .getState()
      .getRecentSwapsByChain(ChainId.mainnet)
      .map(entry => entry.uniqueId)
  ).toEqual([normalized.uniqueId, second.uniqueId, third.uniqueId]);
  expect(swapsStore.getState().getRecentSwapsByChain(ChainId.base)).toEqual([otherChain]);
});

it('keeps the newest three different swaps for a new user', () => {
  const entries = ['a', 'b', 'c', 'd'].map(letter => asset('0x' + letter.repeat(40)));
  entries.forEach(entry => swapsStore.getState().addRecentSwap(entry));
  expect(
    swapsStore
      .getState()
      .getRecentSwapsByChain(ChainId.mainnet)
      .map(entry => entry.uniqueId)
  ).toEqual(
    entries
      .slice(1)
      .reverse()
      .map(entry => entry.uniqueId)
  );
});
