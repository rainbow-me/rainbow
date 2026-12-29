import { expect, it, vi } from 'vitest';

import { useSwapExecution } from './useSwapExecution';

vi.mock('@/state/performance/performance', () => ({ startTimeToSignTracking: vi.fn() }));
vi.mock('./useSwapNavigation', () => ({ NavigationSteps: { SHOW_REVIEW: 1 } }));

it('locks and stops polling before submitting once across two confirmations', () => {
  const isSwapping = { value: false };
  const stop = vi.fn();
  const submit = vi.fn(() => {
    expect(isSwapping.value).toBe(true);
    expect(stop).toHaveBeenCalledOnce();
  });
  const confirm = useSwapExecution({
    configProgress: { value: 1 },
    degenMode: { value: false },
    isSwapping,
    quoteFetchingInterval: { stop },
    canExecute: () => true,
    submit,
  } as unknown as Parameters<typeof useSwapExecution>[0]);

  confirm();
  confirm();

  expect(submit).toHaveBeenCalledOnce();
});
