import { type SharedValue } from 'react-native-reanimated';

import { type useAnimatedInterval } from '@/hooks/reanimated/useAnimatedInterval';
import { startTimeToSignTracking } from '@/state/performance/performance';

import { NavigationSteps } from './useSwapNavigation';

export function useSwapExecution({
  configProgress,
  degenMode,
  isSwapping,
  quoteFetchingInterval,
  canExecute,
  submit,
}: {
  configProgress: SharedValue<number>;
  degenMode: SharedValue<boolean>;
  isSwapping: SharedValue<boolean>;
  quoteFetchingInterval: ReturnType<typeof useAnimatedInterval>;
  canExecute: () => boolean;
  submit: () => void;
}) {
  return () => {
    'worklet';
    if (configProgress.value !== NavigationSteps.SHOW_REVIEW && !degenMode.value) return;
    if (isSwapping.value || !canExecute()) return;
    isSwapping.value = true;
    quoteFetchingInterval.stop();
    startTimeToSignTracking();
    submit();
  };
}
