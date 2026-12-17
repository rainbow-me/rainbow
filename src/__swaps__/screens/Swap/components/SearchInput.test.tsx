import { beforeEach, expect, it, vi } from 'vitest';

import { getColorValueForThemeWorklet } from '@/__swaps__/utils/swaps';
import { getTokenSearchButtonWrapperStyle } from '@/components/token-search/styles';
import { foregroundColors } from '@/design-system/color/palettes';

import { SearchInput } from './SearchInput';

const state = vi.hoisted(() => ({
  dark: false,
  cleanups: [] as (() => void)[],
  solanaAddress: null as string | null,
  selected: { value: null as null | { highContrastColor: { light: string; dark: string } } },
  inputProgress: { value: 1 },
  outputProgress: { value: 1 },
  inputSearchRef: {},
  outputSearchRef: {},
  SwapNavigation: { handleExitSearch: vi.fn(), handleFocusInputSearch: vi.fn(), handleFocusOutputSearch: vi.fn() },
  inputQuery: vi.fn(),
  outputQuery: vi.fn(),
}));
vi.mock('react', async original => ({
  ...(await original<typeof import('react')>()),
  useEffect: (effect: () => () => void) => {
    state.cleanups.push(effect());
  },
}));
vi.mock('../providers/swap-context', () => ({
  useSwapContext: () => ({ ...state, internalSelectedInputAsset: state.selected, internalSelectedOutputAsset: state.selected }),
}));
vi.mock('../providers/evm-swap-provider', () => {
  throw new Error('Shared search must not load the EVM provider');
});
vi.mock('react-native-reanimated', () => ({
  useDerivedValue: (fn: () => unknown) => ({
    get value() {
      return fn();
    },
  }),
  useAnimatedStyle: (fn: () => unknown) => fn(),
}));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({ useSolanaBalancesAddress: () => state.solanaAddress }));
vi.mock('@/design-system/utils/opacity', () => ({ opacity: (color: string, alpha: number) => `${color}:${alpha}` }));
vi.mock('@/components/token-search/SearchInput', () => ({ SearchInput: 'SearchInput' }));
vi.mock('@/design-system', () => ({ useColorMode: () => ({ isDarkMode: state.dark }) }));
vi.mock('@/state/assets/userAssetsSearch', () => ({ userAssetsSearchActions: { setSearchQuery: state.inputQuery } }));
vi.mock('../resources/search/searchV2', () => ({ useSwapsSearchStore: { setState: state.outputQuery } }));
vi.mock('../constants', () => ({ ETH_COLOR: '#25292E', ETH_COLOR_DARK: '#677483' }));
vi.mock('@/styles', () => ({ colors: { dark: '#25292E' } }));
vi.mock('@/redux/store', () => ({ default: {} }));
vi.mock('@/features/config/stores/remoteConfig', () => ({ DEFAULT_SLIPPAGE_BIPS_CHAINID: {} }));
vi.mock('@/state/assets/userAssets', () => ({ userAssetsActions: {} }));

beforeEach(() => {
  vi.clearAllMocks();
  state.cleanups = [];
  state.dark = false;
  state.selected.value = null;
  state.inputProgress.value = 1;
  state.outputProgress.value = 1;
});

it.each([false, true])('uses the shared navigation, refs and query destination for output=%s', output => {
  const { props } = SearchInput({ output });
  expect(props.searchInputRef).toBe(output ? state.outputSearchRef : state.inputSearchRef);
  expect(props.enablePaste).toBe(output);
  expect(props.showButtonWhenNoAsset).toBe(output);
  props.onSearchFocusWorklet();
  expect(output ? state.SwapNavigation.handleFocusOutputSearch : state.SwapNavigation.handleFocusInputSearch).toHaveBeenCalledOnce();
  props.onCancelOrClosePressWorklet();
  expect(state.SwapNavigation.handleExitSearch).toHaveBeenCalledOnce();
  props.onSearchQueryChange('CaseSensitiveMint');
  expect(output ? state.outputQuery : state.inputQuery).toHaveBeenCalledWith(
    output ? { searchQuery: 'CaseSensitiveMint' } : 'CaseSensitiveMint'
  );
  const progress = output ? state.outputProgress : state.inputProgress;
  expect(props.isTokenListFocused.value).toBe(true);
  progress.value = 2;
  expect(props.isSearchFocused.value).toBe(true);
  expect(props.isTokenListFocused.value).toBe(false);
  state.selected.value = { highContrastColor: { light: '#123456', dark: '#abcdef' } };
  expect(props.isAssetSelected.value).toBe(true);
});

it.each([false, true])('preserves selected, missing and paste button colors in dark mode=%s', dark => {
  state.dark = dark;
  for (const output of [false, true]) {
    for (const selected of [null, { highContrastColor: { light: '#123456', dark: '#abcdef' } }]) {
      state.selected.value = selected;
      for (const progress of [1, 2]) {
        state.inputProgress.value = progress;
        state.outputProgress.value = progress;
        const pasteMode = output && progress === 1 && !selected;
        const color = getColorValueForThemeWorklet(pasteMode ? foregroundColors.blue : selected?.highContrastColor, dark);
        const { props } = SearchInput({ output });
        expect(props.animatedButtonStyles.buttonStyle).toEqual({ color });
        expect(props.animatedButtonStyles.buttonWrapperStyle).toEqual(
          getTokenSearchButtonWrapperStyle({ color, isDarkMode: dark, pasteMode })
        );
      }
    }
  }
});

it('accepts Solana mint length when enabled without changing the input/output paste policy', () => {
  state.solanaAddress = null;
  expect(SearchInput({ output: true }).props.maxPasteLength).toBe(42);
  state.solanaAddress = 'enabled';
  expect(SearchInput({ output: true }).props.maxPasteLength).toBe(44);
  expect(SearchInput({ output: false }).props.enablePaste).toBe(false);
});

it.each([false, true])('clears only its own query when search unmounts or changes side, output=%s', output => {
  SearchInput({ output });
  state.cleanups.forEach(cleanup => cleanup());
  expect(output ? state.outputQuery : state.inputQuery).toHaveBeenCalledWith(output ? { searchQuery: '' } : '');
  expect(output ? state.inputQuery : state.outputQuery).not.toHaveBeenCalled();
});
