import { BigNumber } from '@ethersproject/bignumber';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { estimateApprove, estimateApproveGasLimit } from './unlock';

const { estimateApproveGas } = vi.hoisted(() => ({ estimateApproveGas: vi.fn() }));

vi.mock('@ethersproject/contracts', () => ({
  Contract: class {
    estimateGas = { approve: estimateApproveGas };
  },
}));

vi.mock('@/graphql', () => ({}));

vi.mock('@/handlers/web3', () => ({
  getProvider: vi.fn(),
  toHex: vi.fn(),
}));

vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: { getState: vi.fn() },
}));

vi.mock('@/state/pendingTransactions/addNewTransaction', () => ({
  addNewTransaction: vi.fn(),
}));

const parameters = {
  owner: '0x00000000000000000000000000000000000000a1',
  tokenAddress: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
  spender: '0x00000000009726632680fb29d3f7a9734e3010e2',
  chainId: 1,
} as const;

describe('approval gas estimates', () => {
  beforeEach(() => {
    estimateApproveGas.mockReset();
  });

  it('returns the node estimate', async () => {
    estimateApproveGas.mockResolvedValue(BigNumber.from(129_376));

    await expect(estimateApproveGasLimit(parameters)).resolves.toBe('129376');
    await expect(estimateApprove(parameters)).resolves.toBe('129376');
  });

  // A first approval needs ~130k after Glamsterdam: the signing path must not fall back to 55000
  it('throws for signing when the node cannot estimate', async () => {
    estimateApproveGas.mockRejectedValue(new Error('rpc down'));

    await expect(estimateApproveGasLimit(parameters)).rejects.toThrow('rpc down');
  });

  it('throws for signing when the estimate is empty', async () => {
    estimateApproveGas.mockResolvedValue(undefined);

    await expect(estimateApproveGasLimit(parameters)).rejects.toThrow('approval gas estimate is empty');
  });

  it('falls back for fee display when the node cannot estimate', async () => {
    estimateApproveGas.mockRejectedValue(new Error('rpc down'));

    await expect(estimateApprove(parameters)).resolves.toBe('55000');
  });
});
