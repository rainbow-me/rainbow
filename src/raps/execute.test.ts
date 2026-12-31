import { type Signer } from '@ethersproject/abstract-signer';
import { expect, it, vi } from 'vitest';

import { ChainId } from '@/features/network/types/backendNetworks';

import { claimClaimable } from './actions/claimClaimable';
import { swap } from './actions/swap';
import { unlock } from './actions/unlock';
import { resolveApprovalRequirement } from './approval';
import { walletExecuteRap } from './execute';
import { type RapSwapActionParameters } from './references';

vi.mock('@/env', () => ({ IS_TEST: false, IS_DEV: false, IS_PROD: false }));
vi.mock('@/features/delegation/utils/callsExecutionTracking', () => ({ trackCallsExecution: vi.fn() }));
vi.mock('@/features/delegation/utils/managedExecutionFailure', () => ({ resolveManagedExecutionFailure: vi.fn() }));
vi.mock('@/handlers/web3', () => ({ getProvider: vi.fn() }));
vi.mock('@/state/performance/performance', () => ({ executeFn: vi.fn() }));
vi.mock('@/state/swaps/swapsStore', () => ({ swapsStore: {} }));
vi.mock('./actions/claimClaimable', () => ({ claimClaimable: vi.fn() }));
vi.mock('./actions/crosschainSwap', () => ({ crosschainSwap: vi.fn(), prepareCrosschainSwap: vi.fn() }));
vi.mock('./actions/swap', () => ({ swap: vi.fn(), prepareSwap: vi.fn() }));
vi.mock('./actions/unlock', () => ({ unlock: vi.fn(), prepareUnlock: vi.fn() }));
vi.mock('./approval', () => ({ resolveApprovalRequirement: vi.fn() }));
vi.mock('./atomicSwapPreparation', () => ({ buildAtomicExecutionRequirements: vi.fn() }));

function executeClaimAndSwap() {
  vi.mocked(resolveApprovalRequirement).mockResolvedValue({
    requiresApprove: true,
    allowanceTargetAddress: '0x1111111111111111111111111111111111111111',
  });
  vi.mocked(claimClaimable).mockResolvedValue({ hash: '0xclaim', nonce: 10 });
  const parameters = {
    chainId: ChainId.mainnet,
    additionalParams: { claimTxns: [{ nonce: 10 }] },
    quote: {},
  } as RapSwapActionParameters<'claimClaimable'>;

  return walletExecuteRap({} as Signer, 'claimClaimable', parameters);
}

it('stops before the swap and returns the claim result and error when approval fails', async () => {
  vi.mocked(swap).mockClear();
  vi.mocked(unlock).mockRejectedValue(new Error('approval failed'));

  const result = await executeClaimAndSwap();

  expect(swap).not.toHaveBeenCalled();
  expect(result).toEqual({ errorMessage: 'Error: approval failed', hash: '0xclaim', nonce: 10 });
});

it('returns the approval hash and nonce when the swap fails', async () => {
  vi.mocked(unlock).mockResolvedValue({ hash: '0xapproval', nonce: 11 });
  vi.mocked(swap).mockRejectedValue(new Error('swap failed'));

  const result = await executeClaimAndSwap();

  expect(result).toEqual({ errorMessage: 'Error: swap failed', hash: '0xapproval', nonce: 11 });
});
