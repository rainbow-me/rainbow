import { BigNumber } from '@ethersproject/bignumber';
import { type StaticJsonRpcProvider } from '@ethersproject/providers';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { estimateGasWithPadding } from './web3';

vi.mock('@/features/address/data/resolveAddress', () => ({ resolveNameOrAddress: vi.fn() }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({ useBackendNetworksStore: { getState: vi.fn() } }));
vi.mock('@/graphql/__generated__/arc', () => ({ NftTokenType: { Erc721: 'ERC721', Erc1155: 'ERC1155' } }));
vi.mock('@/handlers/assets', () => ({ isNativeAsset: vi.fn() }));
vi.mock('@/state/connectedToAnvil', () => ({ useConnectedToAnvilStore: { getState: vi.fn() } }));

const FROM = '0x1111111111111111111111111111111111111111';
const FRESH_RECIPIENT = '0x4444444444444444444444444444444444444444';
const NEW_ACCOUNT_TRANSFER_GAS = 204_600;
const DELEGATED_EOA_CODE = '0xef01006666666666666666666666666666666666666666';

function createProvider({ code = '0x', estimate = NEW_ACCOUNT_TRANSFER_GAS }: { code?: string; estimate?: number | Error } = {}) {
  return {
    estimateGas: vi.fn(async () => {
      if (estimate instanceof Error) throw estimate;
      return BigNumber.from(estimate);
    }),
    getBlock: vi.fn(async () => ({ gasLimit: BigNumber.from(30_000_000) })),
    getCode: vi.fn(async () => code),
  };
}

function estimate(provider: ReturnType<typeof createProvider>, txPayload: Parameters<typeof estimateGasWithPadding>[0]) {
  return estimateGasWithPadding(txPayload, null, null, provider as unknown as StaticJsonRpcProvider);
}

describe('estimateGasWithPadding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('estimates a value transfer to an address without code instead of returning 21000', async () => {
    const provider = createProvider();

    const gasLimit = await estimate(provider, { from: FROM, to: FRESH_RECIPIENT, value: '0x6f05b59d3b20000' });

    expect(provider.estimateGas).toHaveBeenCalledTimes(1);
    expect(gasLimit).toBe('225060');
  });

  it('estimates a value transfer whose value is a BigNumber', async () => {
    const provider = createProvider();

    await estimate(provider, { from: FROM, to: FRESH_RECIPIENT, value: BigNumber.from(1) });

    expect(provider.estimateGas).toHaveBeenCalledTimes(1);
  });

  it('returns null when a value transfer estimate fails', async () => {
    const provider = createProvider({ estimate: new Error('execution reverted') });

    await expect(estimate(provider, { from: FROM, to: FRESH_RECIPIENT, value: '0x1' })).resolves.toBeNull();
  });

  it('keeps the 21000 shortcut for a 0-value call without data to an address without code', async () => {
    const provider = createProvider();

    await expect(estimate(provider, { from: FROM, to: FRESH_RECIPIENT, value: '0x0' })).resolves.toBe('21000');
    await expect(estimate(provider, { from: FROM, to: FRESH_RECIPIENT })).resolves.toBe('21000');
    expect(provider.estimateGas).not.toHaveBeenCalled();
  });

  it("treats a dapp's empty '0x' value as zero instead of failing the estimate", async () => {
    const provider = createProvider();

    await expect(estimate(provider, { from: FROM, to: FRESH_RECIPIENT, value: '0x' })).resolves.toBe('21000');
    expect(provider.estimateGas).not.toHaveBeenCalled();
  });

  it('estimates a transaction whose value cannot be parsed rather than assuming it is zero', async () => {
    const provider = createProvider();

    await expect(estimate(provider, { from: FROM, to: FRESH_RECIPIENT, value: 'not-a-number' })).resolves.toBe('225060');
    expect(provider.estimateGas).toHaveBeenCalledTimes(1);
  });

  it('estimates a 0-value call to an address with code, such as an EIP-7702 delegated account', async () => {
    const provider = createProvider({ code: DELEGATED_EOA_CODE, estimate: 30_000 });

    await expect(estimate(provider, { from: FROM, to: FRESH_RECIPIENT, value: '0x0' })).resolves.toBe('33000');
    expect(provider.estimateGas).toHaveBeenCalledTimes(1);
  });

  it('estimates a transaction without a recipient instead of returning 21000', async () => {
    const provider = createProvider({ estimate: 100_000 });

    await expect(estimate(provider, { data: '0x6080', from: FROM })).resolves.toBe('110000');
    expect(provider.getCode).not.toHaveBeenCalled();
  });
});
