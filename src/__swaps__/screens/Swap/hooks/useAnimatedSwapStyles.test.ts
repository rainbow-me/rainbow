import { expect, it, vi } from 'vitest';

import { useAnimatedSwapStyles } from './useAnimatedSwapStyles';
import { NavigationSteps } from './useSwapNavigation';
import { SwapWarningType } from './useSwapWarning';

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('react-native-reanimated', () => ({
  useAnimatedStyle: (read: () => object) => new Proxy({}, { get: (_, key) => Reflect.get(read(), key) }),
  useDerivedValue: (read: () => unknown) => ({
    get value() {
      return read();
    },
  }),
  withTiming: (value: unknown) => value,
  withSpring: (value: unknown) => value,
  interpolate: (value: number, inputs: number[], outputs: number[]) => {
    const index = Math.min(
      inputs.length - 2,
      Math.max(
        0,
        inputs.findIndex((v, i) => value >= v && value <= inputs[i + 1])
      )
    );
    const fraction = Math.max(0, Math.min(1, (value - inputs[index]) / (inputs[index + 1] - inputs[index])));
    return outputs[index] + fraction * (outputs[index + 1] - outputs[index]);
  },
}));
vi.mock('./useSwapWarning', () => ({ SwapWarningType: { none: 0, no_quote_available: 1 } }));
vi.mock('@/components/animations/AnimatedSpinner', () => ({ spinnerExitConfig: {} }));
vi.mock('@/components/animations/animationConfigs', () => ({ SPRING_CONFIGS: {}, TIMING_CONFIGS: {} }));
vi.mock('@/__swaps__/utils/swaps', () => ({ getColorValueForThemeWorklet: () => '#123456' }));
vi.mock('@/design-system', () => ({ useColorMode: () => ({ isDarkMode: false }) }));
vi.mock('@/design-system/utils/opacity', () => ({ opacity: (color: string) => color }));
vi.mock('@/utils/safeAreaInsetValues', () => ({ default: { bottom: 20 } }));
vi.mock('@/components/token-search/constants', () => ({ TOKEN_SEARCH_FOCUSED_INPUT_HEIGHT: 64 }));
vi.mock('../constants', () => ({
  BASE_INPUT_HEIGHT: 144,
  EXPANDED_INPUT_HEIGHT: 500,
  BOTTOM_ACTION_BAR_HEIGHT: 114,
  REVIEW_SHEET_HEIGHT: 412,
  REVIEW_SHEET_ROW_GAP: 24,
  REVIEW_SHEET_ROW_HEIGHT: 10,
  REVIEW_SHEET_SPONSORED_GAS_OFFSET: 50,
  SETTINGS_SHEET_HEIGHT: 200,
  SETTINGS_SHEET_ROW_GAP: 24,
}));
vi.mock('@/styles/constants', () => ({ THICK_BORDER_WIDTH: 1 }));

it('drives cards, search, keyboard and review visibility from the same navigation values', () => {
  const state = {
    swapWarningType: { value: SwapWarningType.none },
    reviewPanelHeight: { value: 378 },
    configProgress: { value: NavigationSteps.INPUT_ELEMENT_FOCUSED },
    degenMode: { value: false },
    gasPanelHeight: { value: 0 },
    inputProgress: { value: 0 },
    outputProgress: { value: 0 },
    isFetching: { value: false },
    internalSelectedInputAsset: { value: null },
    internalSelectedOutputAsset: { value: null },
    swapInfo: { value: { areAllInputsZero: false, areBothAssetsSet: true, isBridging: false } },
  } as unknown as Parameters<typeof useAnimatedSwapStyles>[0];
  const styles = useAnimatedSwapStyles(state);
  expect(styles.inputStyle.pointerEvents).toBe('auto');
  expect(styles.inputTokenListStyle.pointerEvents).toBe('none');
  expect(styles.bottomControlsStyle.pointerEvents).toBe('box-none');
  state.inputProgress.value = NavigationSteps.TOKEN_LIST_FOCUSED;
  expect(styles.inputStyle.opacity).toBe(0);
  expect(styles.inputTokenListStyle.pointerEvents).toBe('auto');
  expect(styles.bottomControlsStyle.pointerEvents).toBe('none');
  state.inputProgress.value = NavigationSteps.SEARCH_FOCUSED;
  expect(styles.focusedSearchStyle.pointerEvents).toBe('none');
  state.inputProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
  state.outputProgress.value = NavigationSteps.TOKEN_LIST_FOCUSED;
  expect(styles.outputStyle.opacity).toBe(0);
  expect(styles.outputTokenListStyle.pointerEvents).toBe('auto');
  state.outputProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
  state.configProgress.value = NavigationSteps.SHOW_REVIEW;
  expect(styles.hideWhileReviewingOrConfiguringGas.pointerEvents).toBe('none');
  expect(styles.swapActionWrapperStyle.height).toBe(378);
  state.configProgress.value = NavigationSteps.INPUT_ELEMENT_FOCUSED;
  expect(styles.hideWhileReviewingOrConfiguringGas.pointerEvents).toBe('auto');
  expect(styles.swapActionWrapperStyle.height).toBe(114);
});
