import { beforeEach, expect, it, vi } from 'vitest';

import { SwapInputAsset } from '@/__swaps__/screens/Swap/components/SwapInputAsset';
import { SwapOutputAsset } from '@/__swaps__/screens/Swap/components/SwapOutputAsset';
import { extractColorValueForColors } from '@/__swaps__/utils/swaps';
import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';

import { getSwapAssetColors as appearance } from './getSwapAssetColors';

const state = vi.hoisted(() => ({ isDarkMode: false, inWorklet: false, context: {} as Record<string, unknown> }));
vi.mock('@/__swaps__/screens/Swap/providers/swap-context', () => ({ useSwapContext: () => state.context }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, StyleSheet: { create: (styles: unknown) => styles } }));
vi.mock('react-native-screen-corner-radius', () => ({ ScreenCornerRadius: 0 }));
vi.mock('@/__swaps__/screens/Swap/components/TokenList/TokenList', () => ({ TokenList: 'TokenList' }));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'View' },
  useSharedValue: (value: unknown) => ({ value }),
  useDerivedValue: (fn: () => unknown) => {
    state.inWorklet = true;
    try {
      return { value: fn() };
    } finally {
      state.inWorklet = false;
    }
  },
}));
vi.mock('@/__swaps__/utils/swaps', async original => {
  const actual = await original<typeof import('@/__swaps__/utils/swaps')>();
  return {
    ...actual,
    extractColorValueForColors: (params: Parameters<typeof actual.extractColorValueForColors>[0]) => {
      expect(state.inWorklet).toBe(false);
      return actual.extractColorValueForColors(params);
    },
  };
});
vi.mock('@/design-system', async () => ({
  globalColors: (await import('@/design-system/color/palettes')).globalColors,
  Box: 'Box',
  Text: 'Text',
  useColorMode: () => ({ isDarkMode: state.isDarkMode }),
}));
vi.mock('@/__swaps__/screens/Swap/components/BalanceBadge', () => ({ BalanceBadge: 'BalanceBadge' }));
vi.mock('@/__swaps__/screens/Swap/components/FadeMask', () => ({ FadeMask: 'FadeMask' }));
vi.mock('@/__swaps__/screens/Swap/components/SwapActionButton', () => ({ SwapActionButton: 'SwapActionButton' }));
vi.mock('@/__swaps__/screens/Swap/components/SwapAssetFields', () => ({ SwapAssetFields: 'SwapAssetFields' }));
vi.mock('@/__swaps__/screens/Swap/components/AnimatedSwapCoinIcon', () => ({ AnimatedSwapCoinIcon: 'Icon' }));
vi.mock('@/features/network/components/ChainImage', () => ({ ChainImage: 'ChainImage' }));
vi.mock('@/resources/assets/assetBalance', () => ({}));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: { getState: () => ({ getChainsLabel: () => ({}) }) },
}));
vi.mock('@/__swaps__/screens/Swap/components/SwapCoinIconTextFallback', () => ({ SwapCoinIconTextFallback: 'Fallback' }));
vi.mock('@/__swaps__/screens/Swap/components/SwapInput', () => ({ SwapInput: 'SwapInput' }));
vi.mock('@/__swaps__/screens/Swap/components/SwapNumberPad', () => ({ SwapNumberPad: 'NumberPad' }));
vi.mock('@/__swaps__/screens/Swap/components/SwapSlider', () => ({ SwapSlider: 'Slider' }));
vi.mock('@/components/buttons/GestureHandlerButton', () => ({ GestureHandlerButton: 'Button' }));
vi.mock('@/components/coin-icon/RainbowCoinIcon', () => ({ default: 'Icon' }));
vi.mock('@react-native-masked-view/masked-view', () => ({ default: 'MaskedView' }));

vi.mock('@/__swaps__/screens/Swap/constants', () => ({
  BASE_INPUT_WIDTH: 350,
  INPUT_INNER_WIDTH: 320,
  ETH_COLOR: '#25292E',
  ETH_COLOR_DARK: '#677483',
  MAXIMUM_SIGNIFICANT_DECIMALS: 6,
  SCRUBBER_WIDTH: 16,
  SLIDER_WIDTH: 335,
  STABLECOIN_MINIMUM_SIGNIFICANT_DECIMALS: 2,
}));
vi.mock('@/styles', () => ({ colors: { dark: '#25292E' } }));
vi.mock('@/redux/store', () => ({ default: {} }));
vi.mock('@/features/config/stores/remoteConfig', () => ({ DEFAULT_SLIPPAGE_BIPS_CHAINID: {} }));
vi.mock('@/state/assets/userAssets', () => ({ userAssetsActions: {} }));

beforeEach(() => {
  state.isDarkMode = false;
});

it.each([{}, { primary: '#9945FF', fallback: '#2775CA', shadow: '#331155' }, { fallback: '#2775CA' }])(
  'uses the actual EVM transformation for both ecosystems with colors %j',
  colors => {
    const expected = extractColorValueForColors({ colors });
    for (const token of [TEST_SWAP_ASSETS.bonk, TEST_SWAP_ASSETS['base-usdc']]) {
      expect(appearance({ ...token, colors })).toEqual({ ...expected, symbol: token.symbol });
    }
  }
);

it('retains the native ETH color policy and the shared empty-selection fallback', () => {
  const expected = extractColorValueForColors({ colors: {} });
  expect(appearance({ ...TEST_SWAP_ASSETS['base-eth'], colors: { primary: '#9945FF' } })).toEqual({ ...expected, symbol: 'ETH' });
  expect(appearance(null)).toEqual({ ...expected, symbol: '' });
});

it.each([false, true])('reads shared card colors from context on selection/color changes in dark mode=%s', isDarkMode => {
  state.isDarkMode = isDarkMode;
  const selections = [
    { ...TEST_SWAP_ASSETS.bonk, colors: { primary: '#FFD700' } },
    { ...TEST_SWAP_ASSETS['base-usdc'], colors: { primary: '#111111' } },
    { ...TEST_SWAP_ASSETS.bonk, colors: { fallback: '#2775CA' } },
    TEST_SWAP_ASSETS.bonk,
  ];
  for (const token of selections) {
    const expected = appearance(token);
    state.context = {
      internalSelectedInputAsset: { value: expected },
      internalSelectedOutputAsset: { value: expected },
      AnimatedSwapStyles: {},
      inputProgress: { value: 1 },
      outputProgress: { value: 0 },
    };
    for (const [component, output] of [
      [SwapInputAsset, false],
      [SwapOutputAsset, true],
    ] as const) {
      const card = component();
      expect(card.props.asset.value).toEqual(expected);
      expect(card.props.progress).toBe(output ? state.context.outputProgress : state.context.inputProgress);
      expect(card.props.children[1].props.children.props.output).toBe(output);
    }
  }
  expect(appearance(selections[0]).highContrastColor).not.toEqual(appearance(selections[1]).highContrastColor);
  expect(appearance(selections[0]).tintedBackgroundColor).not.toEqual(appearance(selections[1]).tintedBackgroundColor);
  expect(appearance(selections[0]).mixedShadowColor.light).not.toBe(appearance(selections[1]).mixedShadowColor.light);
  expect(appearance(selections[0]).textColor.dark).not.toBe(appearance(selections[2]).textColor.dark);
});

vi.mock('@/components/token-search/constants', () => ({ TOKEN_SEARCH_INPUT_HORIZONTAL_PADDING: 16 }));
vi.mock('@/styles/constants', () => ({ THICK_BORDER_WIDTH: 1 }));
