import { Wallet } from '@ethersproject/wallet';
import { type Address } from 'viem';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type RelayExecutionId } from '@rainbow-me/sdk';

import { STAKING_CHAIN_ID } from '../constants';
import { type StakingPositionData } from '../stores/rnbwStakingPositionStore';
import { type RnbwStakingExecution } from './executeRnbwStakingCalls';
import { prepareUnstakeRnbw } from './prepareUnstakeRnbw';
import { unstakeRnbw } from './unstakeRnbw';

const mockGetProvider = vi.fn();
const mockLoadWallet = vi.fn<(...args: [unknown]) => Promise<unknown>>();
const mockFetchPosition = vi.fn<(...args: [undefined, { force: boolean } | undefined]) => Promise<void>>();
const mockGetPosition = vi.fn<(...args: []) => StakingPositionData | null>();
const mockFetchExitFee = vi.fn<(...args: [undefined, { force: boolean } | undefined]) => Promise<void>>();
const mockGetExitFee = vi.fn<(...args: []) => number | null>();
const mockExecuteUnstakeRnbw = vi.fn<(...args: [unknown]) => Promise<RnbwStakingExecution>>();
const mockPollForStakingUpdate = vi.fn<(...args: [string]) => Promise<boolean>>();
const mockTrack = vi.fn();
const mockPrepareUnstakeRnbw = vi.fn<(...args: [unknown]) => Promise<unknown>>();

vi.mock('@/analytics', () => ({
  analytics: {
    event: {
      rnbwStakingUnstake: 'rnbw_staking.unstake',
      rnbwStakingUnstakeFailed: 'rnbw_staking.unstake.failed',
    },
    track: (...args: unknown[]) => mockTrack(...args),
  },
}));

vi.mock('@/handlers/web3', () => ({
  getProvider: () => mockGetProvider(),
}));

vi.mock('@/features/wallet/data/loadWallet', () => ({
  loadWallet: (params: unknown) => mockLoadWallet(params),
}));

vi.mock('../stores/rnbwStakingPositionStore', () => ({
  useStakingPositionStore: {
    getState: () => ({
      fetch: (params: undefined, options?: { force: boolean }) => mockFetchPosition(params, options),
      getData: () => mockGetPosition(),
    }),
  },
}));

vi.mock('../stores/rnbwStakingExitFeeStore', () => ({
  useStakingExitFeeStore: {
    getState: () => ({
      fetch: (params: undefined, options?: { force: boolean }) => mockFetchExitFee(params, options),
      getData: () => mockGetExitFee(),
    }),
  },
}));

vi.mock('./executeUnstakeRnbw', () => ({
  executeUnstakeRnbw: (params: unknown) => mockExecuteUnstakeRnbw(params),
}));

vi.mock('./pollForStakingUpdate', () => ({
  pollForStakingUpdate: (originalStakedRnbwShares: string) => mockPollForStakingUpdate(originalStakedRnbwShares),
}));

vi.mock('./prepareUnstakeRnbw', () => ({
  prepareUnstakeRnbw: (params: unknown) => mockPrepareUnstakeRnbw(params),
}));

vi.mock('@/utils/ethereumUtils', () => ({
  getUniqueId: (address: string, chainId: number) => `${address}_${chainId}`,
}));

const ACCOUNT: Address = '0x3333333333333333333333333333333333333333';
const PRIVATE_KEY = '0x0123456789012345678901234567890123456789012345678901234567890123';
const TX_HASH = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const EXECUTION_ID: RelayExecutionId = '0x0101010101010101010101010101010101010101010101010101010101010101';
const GAS_PARAMS = { maxFeePerGas: '10', maxPriorityFeePerGas: '1' };
const PROVIDER = { name: 'provider' };
const PREPARED_UNSTAKE = {
  preparedCalls: {
    executionId: EXECUTION_ID,
    kind: 'calls.managed',
    review: { fees: { payer: 'sponsor' } },
  },
};

const EXIT_FEE_PERCENTAGE = 5;

const POSITION: StakingPositionData = {
  allTiers: [],
  decimals: 18,
  hasPosition: true,
  lastUpdateTime: '0',
  pnl: {
    netProfit: '0',
    totalCashbackReceived: '0',
    totalExitFeePaid: '0',
    totalRnbwStaked: '0',
    totalRnbwUnstaked: '0',
    exchangeRateGain: '0',
  },
  sessionPnl: {
    netProfit: '0',
    totalCashbackReceived: '0',
    totalExitFeePaid: '0',
    totalRnbwStaked: '0',
    totalRnbwUnstaked: '0',
    exchangeRateGain: '50000000000000000000',
  },
  poolShares: '900000000000000000000',
  stakedRnbw: '1000000000000000000000',
  stakedValueInCurrency: '1000',
  stakingStartTime: '0',
  tier: {
    cashbackBps: 0,
    level: 'STAKING_TIER_LEVEL_BASIC',
    minStakeAmount: '0',
    name: 'Basic',
  },
};

async function prepareCallsForTest() {
  const prepared = await prepareUnstakeRnbw({ accountAddress: ACCOUNT });
  if (!prepared) throw new Error('Expected prepared unstake calls');
  return prepared;
}

function manualExecution(): RnbwStakingExecution {
  return {
    executionMode: 'manual',
    txHash: TX_HASH,
    waitForConfirmation: () => Promise.resolve(),
  };
}

function sponsoredExecution(): RnbwStakingExecution {
  return {
    executionMode: 'sponsored',
    executionId: EXECUTION_ID,
    waitForConfirmation: () => Promise.resolve(),
  };
}

function recordCallOrder(): { order: string[]; record: (name: string) => void } {
  const order: string[] = [];
  return {
    order,
    record: (name: string) => {
      order.push(name);
    },
  };
}

describe('unstakeRnbw', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetProvider.mockReturnValue(PROVIDER);
    mockLoadWallet.mockResolvedValue(new Wallet(PRIVATE_KEY));
    mockGetPosition.mockReturnValue(POSITION);
    mockFetchPosition.mockResolvedValue(undefined);
    mockGetExitFee.mockReturnValue(EXIT_FEE_PERCENTAGE);
    mockFetchExitFee.mockResolvedValue(undefined);
    mockExecuteUnstakeRnbw.mockResolvedValue(manualExecution());
    mockPollForStakingUpdate.mockResolvedValue(true);
    mockPrepareUnstakeRnbw.mockResolvedValue(PREPARED_UNSTAKE);
  });

  it('refreshes the staking position and exit fee together before submission and delegates to executeUnstakeRnbw', async () => {
    const { order, record } = recordCallOrder();
    let resolvePositionFetch: (() => void) | undefined;
    mockFetchPosition.mockImplementation(() => {
      record('fetch position');
      return new Promise<void>(resolve => {
        resolvePositionFetch = resolve;
      });
    });
    mockFetchExitFee.mockImplementation(async () => {
      record('fetch exit fee');
    });
    mockExecuteUnstakeRnbw.mockImplementation(async () => {
      record('execute');
      return manualExecution();
    });

    const unstakePromise = unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: Promise.resolve(null) });
    await vi.waitFor(() => expect(order).toEqual(['fetch position', 'fetch exit fee']));
    resolvePositionFetch?.();
    await unstakePromise;

    expect(mockFetchPosition).toHaveBeenCalledWith(undefined, { force: true });
    expect(mockFetchExitFee).toHaveBeenCalledWith(undefined, { force: true });
    expect(mockGetProvider).toHaveBeenCalled();
    expect(mockLoadWallet).toHaveBeenCalledWith({ address: ACCOUNT, provider: PROVIDER });
    expect(mockExecuteUnstakeRnbw).toHaveBeenCalledWith(
      expect.objectContaining({
        address: ACCOUNT,
        expectedReceiveAmountRaw: '950000000000000000000',
        gasParams: GAS_PARAMS,
        preparedCalls: null,
        provider: PROVIDER,
      })
    );
    expect(order).toEqual(['fetch position', 'fetch exit fee', 'execute']);
  });

  it('returns after submitting the unstake execution', async () => {
    let resolveConfirmation: (() => void) | undefined;
    const confirmationPromise = new Promise<void>(resolve => {
      resolveConfirmation = resolve;
    });
    mockExecuteUnstakeRnbw.mockResolvedValue({
      executionMode: 'manual',
      txHash: TX_HASH,
      waitForConfirmation: () => confirmationPromise,
    });

    const result = await unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: Promise.resolve(null) });

    expect(result.txHash).toBe(TX_HASH);
    expect(mockExecuteUnstakeRnbw).toHaveBeenCalled();
    expect(mockPollForStakingUpdate).not.toHaveBeenCalled();

    const waitPromise = result.waitForConfirmation();
    expect(mockPollForStakingUpdate).not.toHaveBeenCalled();

    resolveConfirmation?.();
    await waitPromise;
    expect(mockPollForStakingUpdate).toHaveBeenCalledWith(POSITION.poolShares);
  });

  it('throws when refreshed position data is missing', async () => {
    mockGetPosition.mockReturnValue(null);

    await expect(unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: Promise.resolve(null) })).rejects.toThrow(
      '[unstakeRnbw]: Position data missing'
    );
    expect(mockExecuteUnstakeRnbw).not.toHaveBeenCalled();
  });

  it('throws when the refreshed exit fee is missing', async () => {
    mockGetExitFee.mockReturnValueOnce(EXIT_FEE_PERCENTAGE).mockReturnValueOnce(null);

    await expect(unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: Promise.resolve(null) })).rejects.toThrow(
      '[unstakeRnbw]: Exit fee missing'
    );
    expect(mockExecuteUnstakeRnbw).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'changes between snapshot and refresh', initial: 5, refreshed: 7 },
    { name: 'was not loaded before the refresh', initial: null, refreshed: 5 },
  ])('throws when the exit fee percentage $name', async ({ initial, refreshed }) => {
    mockGetExitFee.mockReturnValueOnce(initial).mockReturnValueOnce(refreshed);

    await expect(unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: Promise.resolve(null) })).rejects.toThrow(
      '[unstakeRnbw]: Exit fee percentage changed'
    );
    expect(mockExecuteUnstakeRnbw).not.toHaveBeenCalled();
  });

  it('waits for the execution to confirm before polling staking data', async () => {
    const { order, record } = recordCallOrder();
    mockExecuteUnstakeRnbw.mockResolvedValue({
      executionMode: 'manual',
      txHash: TX_HASH,
      waitForConfirmation: async () => {
        record('waitForConfirmation');
      },
    });
    mockPollForStakingUpdate.mockImplementation(async () => {
      record('pollForStakingUpdate');
      return true;
    });

    const result = await unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: Promise.resolve(null) });
    await result.waitForConfirmation();

    expect(mockPollForStakingUpdate).toHaveBeenCalledWith(POSITION.poolShares);
    expect(order).toEqual(['waitForConfirmation', 'pollForStakingUpdate']);
  });

  it('tracks the success analytics payload with executionMode and txHash for manual execution', async () => {
    const result = await unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: Promise.resolve(null) });
    await result.waitForConfirmation();

    expect(mockTrack).toHaveBeenCalledWith('rnbw_staking.unstake', {
      chainId: STAKING_CHAIN_ID,
      executionMode: 'manual',
      txHash: TX_HASH,
      executionId: undefined,
      stakedAmount: '1000',
      expectedExitFee: '50',
      expectedReceiveAmount: '950',
      pnl: '0',
    });
  });

  it('passes prepared calls through to executeUnstakeRnbw when the resolved signer is a software wallet', async () => {
    await unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: prepareCallsForTest() });

    expect(mockExecuteUnstakeRnbw).toHaveBeenCalledWith(
      expect.objectContaining({
        preparedCalls: PREPARED_UNSTAKE.preparedCalls,
      })
    );
  });

  it('skips prepared calls when the signer is not a software wallet', async () => {
    const hardwareSigner = { sendTransaction: vi.fn() };
    mockLoadWallet.mockResolvedValue(hardwareSigner);

    await unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: prepareCallsForTest() });

    expect(mockExecuteUnstakeRnbw).toHaveBeenCalledWith(
      expect.objectContaining({
        preparedCalls: null,
      })
    );
  });

  it('tracks executionId and sponsored execution mode in the success analytics payload', async () => {
    mockExecuteUnstakeRnbw.mockResolvedValue(sponsoredExecution());

    const result = await unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: prepareCallsForTest() });
    await result.waitForConfirmation();

    expect(mockTrack).toHaveBeenCalledWith('rnbw_staking.unstake', {
      chainId: STAKING_CHAIN_ID,
      executionMode: 'sponsored',
      txHash: undefined,
      executionId: EXECUTION_ID,
      stakedAmount: '1000',
      expectedExitFee: '50',
      expectedReceiveAmount: '950',
      pnl: '0',
    });
  });

  it('tracks the failure analytics payload when submission fails', async () => {
    const error = new Error('boom');
    mockExecuteUnstakeRnbw.mockRejectedValueOnce(error);

    await expect(unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: Promise.resolve(null) })).rejects.toBe(error);

    expect(mockTrack).toHaveBeenCalledWith('rnbw_staking.unstake.failed', {
      chainId: STAKING_CHAIN_ID,
      executionMode: 'manual',
      stakedAmount: '1000',
      errorMessage: 'boom',
    });
    expect(mockTrack).not.toHaveBeenCalledWith('rnbw_staking.unstake', expect.anything());
  });

  it('allows a zero exit fee percentage', async () => {
    mockGetExitFee.mockReturnValue(0);

    const result = await unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: Promise.resolve(null) });
    await result.waitForConfirmation();

    expect(mockExecuteUnstakeRnbw).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedReceiveAmountRaw: POSITION.stakedRnbw,
      })
    );
    expect(mockTrack).toHaveBeenCalledWith('rnbw_staking.unstake', {
      chainId: STAKING_CHAIN_ID,
      executionMode: 'manual',
      txHash: TX_HASH,
      executionId: undefined,
      stakedAmount: '1000',
      expectedExitFee: '0',
      expectedReceiveAmount: '1000',
      pnl: '50',
    });
  });

  it('records sponsored execution mode when sponsored submission fails before returning an execution', async () => {
    const error = new Error('relay rejected execution');
    mockExecuteUnstakeRnbw.mockRejectedValueOnce(error);

    await expect(unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: prepareCallsForTest() })).rejects.toBe(error);

    expect(mockTrack).toHaveBeenCalledWith('rnbw_staking.unstake.failed', {
      chainId: STAKING_CHAIN_ID,
      executionMode: 'sponsored',
      stakedAmount: '1000',
      errorMessage: 'relay rejected execution',
    });
  });

  it('records the sponsored execution mode on failure analytics when sponsored execution reports a relay failure', async () => {
    const error = new Error('relay reported failure');
    mockExecuteUnstakeRnbw.mockResolvedValueOnce({
      executionMode: 'sponsored',
      executionId: EXECUTION_ID,
      waitForConfirmation: async () => {
        throw error;
      },
    });

    const result = await unstakeRnbw({ address: ACCOUNT, gasParams: GAS_PARAMS, preparedCalls: prepareCallsForTest() });
    await expect(result.waitForConfirmation()).rejects.toBe(error);

    expect(mockTrack).toHaveBeenCalledWith('rnbw_staking.unstake.failed', {
      chainId: STAKING_CHAIN_ID,
      executionMode: 'sponsored',
      stakedAmount: '1000',
      errorMessage: 'relay reported failure',
    });
  });
});
