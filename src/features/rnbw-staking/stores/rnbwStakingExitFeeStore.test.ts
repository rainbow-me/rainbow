import { Logger } from '@ethersproject/logger';
import { encodeFunctionResult } from 'viem';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { time } from '@/framework/core/utils/time';

import { STAKING_ABI } from '../constants';
import { type prefetchRnbwStakingPosition as Prefetch } from '../utils/prefetchRnbwStakingPosition';
import { type useStakingExitFeeStore as ExitFeeStore } from './rnbwStakingExitFeeStore';

const provider = vi.hoisted(() => ({ call: vi.fn<(...args: [unknown]) => Promise<string>>() }));
vi.mock('@/handlers/web3', () => ({ getProvider: () => provider }));

const logger = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }));
vi.mock('@/logger', async importOriginal => ({ ...(await importOriginal<typeof import('@/logger')>()), logger }));

const fetchPosition = vi.hoisted(() => vi.fn<(...args: [unknown, unknown]) => Promise<null>>());
vi.mock('./rnbwStakingPositionStore', () => ({
  useStakingPositionStore: { getState: () => ({ fetch: fetchPosition }) },
}));

vi.mock('@/features/config/stores/experimentalConfigStore', () => ({ getExperimentalFlag: () => true }));
vi.mock('@/features/config/stores/remoteConfig', () => ({ getRemoteConfig: () => ({ rnbw_membership_enabled: true }) }));

const EXIT_FEE_BPS_RESULT = encodeFunctionResult({ abi: STAKING_ABI, functionName: 'exitFeeBps', result: 1500n });

let useStakingExitFeeStore: typeof ExitFeeStore;
let prefetchRnbwStakingPosition: typeof Prefetch;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  provider.call.mockReset();
  logger.info.mockReset();
  logger.error.mockReset();
  fetchPosition.mockReset().mockResolvedValue(null);
  ({ useStakingExitFeeStore } = await import('./rnbwStakingExitFeeStore'));
  ({ prefetchRnbwStakingPosition } = await import('../utils/prefetchRnbwStakingPosition'));
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('useStakingExitFeeStore', () => {
  it('serves a cached exit fee to the startup prefetch for a day, while a forced read still reaches the chain', async () => {
    provider.call.mockResolvedValue(EXIT_FEE_BPS_RESULT);

    await prefetchRnbwStakingPosition();
    expect(provider.call).toHaveBeenCalledTimes(1);
    expect(useStakingExitFeeStore.getState().getData()).toBe(15);

    vi.setSystemTime(Date.now() + time.minutes(5));
    await prefetchRnbwStakingPosition();
    vi.setSystemTime(Date.now() + time.hours(23));
    await prefetchRnbwStakingPosition();
    expect(provider.call).toHaveBeenCalledTimes(1);
    expect(fetchPosition).toHaveBeenCalledTimes(3);
    expect(fetchPosition).toHaveBeenLastCalledWith(undefined, { force: true });

    await useStakingExitFeeStore.getState().fetch(undefined, { force: true });
    expect(provider.call).toHaveBeenCalledTimes(2);
  });

  it('re-reads the exit fee on the startup prefetch once the cached value is a day old', async () => {
    provider.call.mockResolvedValue(EXIT_FEE_BPS_RESULT);

    await prefetchRnbwStakingPosition();
    vi.setSystemTime(Date.now() + time.hours(25));
    await prefetchRnbwStakingPosition();

    expect(provider.call).toHaveBeenCalledTimes(2);
  });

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
