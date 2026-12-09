import { Logger } from '@ethersproject/logger';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type useStakingExitFeeStore as ExitFeeStore } from './rnbwStakingExitFeeStore';

const provider = vi.hoisted(() => ({ call: vi.fn<(...args: [unknown]) => Promise<string>>() }));
vi.mock('@/handlers/web3', () => ({ getProvider: () => provider }));

const logger = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }));
vi.mock('@/logger', async importOriginal => ({ ...(await importOriginal<typeof import('@/logger')>()), logger }));

let useStakingExitFeeStore: typeof ExitFeeStore;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  provider.call.mockReset();
  logger.info.mockReset();
  logger.error.mockReset();
  ({ useStakingExitFeeStore } = await import('./rnbwStakingExitFeeStore'));
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('useStakingExitFeeStore', () => {
  it.each([
    {
      name: 'reports nothing to Sentry when the RPC request gets no response',
      failure: () =>
        Object.assign(new Error('missing revert data in call exception'), {
          code: Logger.errors.CALL_EXCEPTION,
          error: { code: Logger.errors.SERVER_ERROR, reason: 'missing response' },
        }),
      reported: false,
    },
    {
      name: 'reports an unreadable result as an error',
      failure: null,
      reported: true,
    },
  ])('$name', async ({ failure, reported }) => {
    if (failure) provider.call.mockRejectedValue(failure());
    else provider.call.mockResolvedValue('0x');

    await useStakingExitFeeStore.getState().fetch(undefined, { force: true });

    expect(useStakingExitFeeStore.getState().getData()).toBeNull();
    expect(useStakingExitFeeStore.getState().status).toBe('error');
    expect(logger.error).toHaveBeenCalledTimes(reported ? 1 : 0);
    expect(logger.info).toHaveBeenCalledTimes(reported ? 0 : 1);
  });
});
