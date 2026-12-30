import { getIcapAddress } from '@ethersproject/address';
import { type StaticJsonRpcProvider, type TransactionRequest } from '@ethersproject/providers';
import { getAddress } from 'viem';
import { beforeEach, describe, expect, test, vi, type Mock } from 'vitest';

import type { SelectedGasFee } from '@/features/gas/types/gas';
import { parseGasParamsForTransaction } from '@/features/gas/utils/parseGas';
import { ChainId } from '@/features/network/types/backendNetworks';
import { estimateGasWithPadding } from '@/handlers/web3';
import { getNextNonce } from '@/state/nonces';

import { buildTransaction } from './buildTransaction';

vi.mock('@/features/gas/utils/parseGas', () => ({
  parseGasParamsForTransaction: vi.fn(),
}));
vi.mock('@/handlers/web3', () => ({
  estimateGasWithPadding: vi.fn(),
  toHex: vi.fn(),
}));
vi.mock('@/logger', () => ({
  RainbowError: class RainbowError extends Error {},
  logger: {
    DebugContext: { walletconnect: 'walletconnect' },
    debug: vi.fn(),
    error: vi.fn(),
  },
}));
vi.mock('@/state/nonces', () => ({
  getNextNonce: vi.fn(),
}));

const account = getAddress('0xd8da6bf26964af9d7eed9e03e53415d37aa96045');
const otherAccount = getAddress('0xab5801a7d398351b8be11c439e05c5b3259aec9b');
const nonHexAccount = getIcapAddress(otherAccount);
const gasParams = { maxFeePerGas: '0x2', maxPriorityFeePerGas: '0x1' };

const mockEstimateGasWithPadding = estimateGasWithPadding as Mock;
const mockGetNextNonce = getNextNonce as Mock;
const mockParseGasParamsForTransaction = parseGasParamsForTransaction as Mock;

beforeEach(() => {
  vi.resetAllMocks();

  mockEstimateGasWithPadding.mockResolvedValue('21000');
  mockGetNextNonce.mockResolvedValue(7);
  mockParseGasParamsForTransaction.mockReturnValue(gasParams);
});

function build(params: Partial<TransactionRequest>) {
  return buildTransaction({
    address: account,
    chainId: ChainId.mainnet,
    params,
    selectedGasFee: {} as SelectedGasFee,
    provider: {} as StaticJsonRpcProvider,
  });
}

describe('buildTransaction', () => {
  test('builds a transaction for a valid request', async () => {
    const transaction = await build({ from: account, to: otherAccount, data: '0x12345678', value: '0x0', gasLimit: '0x5208' });

    expect(transaction).toEqual({
      ...gasParams,
      gasLimit: '0x5208',
      type: undefined,
      from: account,
      to: otherAccount,
      data: '0x12345678',
      value: '0x0',
      nonce: 7,
    });
    expect(mockGetNextNonce).toHaveBeenCalledWith({ address: account, chainId: ChainId.mainnet });
  });

  test.each([
    ['a recipient name', { from: account, to: 'vitalik.eth' }, 'Invalid transaction recipient'],
    ['a recipient that is not a 0x address', { from: account, to: nonHexAccount }, 'Invalid transaction recipient'],
    [
      'a sender other than the signing account',
      { from: otherAccount, to: otherAccount },
      'Transaction sender does not match the signing account',
    ],
    ['calldata as a byte array', { from: account, to: otherAccount, data: Uint8Array.from([0x12, 0x34]) }, 'Invalid transaction calldata'],
  ])('rejects %s before estimating gas or taking a nonce', async (_, params: Partial<TransactionRequest>, message) => {
    await expect(build(params)).rejects.toThrow(message);

    expect(mockEstimateGasWithPadding).not.toHaveBeenCalled();
    expect(mockGetNextNonce).not.toHaveBeenCalled();
  });
});
