import { type StaticJsonRpcProvider } from '@ethersproject/providers';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ParsedAddressAsset } from '@/entities/tokens';
import { ChainId } from '@/features/network/types/backendNetworks';
import { createSignableTransaction, estimateGasLimit } from '@/handlers/web3';
import { WrappedAlert as Alert } from '@/helpers/alert';
import { sendTransaction } from '@/model/wallet';
import { addNewTransaction } from '@/state/pendingTransactions/addNewTransaction';

import { submitPaidSend } from './useSendSubmit';

vi.mock('@/handlers/web3', () => ({
  assetIsParsedAddressAsset: vi.fn(),
  assetIsUniqueAsset: vi.fn(),
  createSignableTransaction: vi.fn(),
  estimateGasLimit: vi.fn(),
}));

vi.mock('@/handlers/assets', () => ({
  isNativeAsset: (address: string) => address === NATIVE_ADDRESS,
}));

vi.mock('@/features/gas/utils/parseGas', () => ({
  parseGasParamsForTransaction: () => ({ maxFeePerGas: '0x3b9aca00', maxPriorityFeePerGas: '0x5f5e100' }),
}));

vi.mock('@/model/wallet', () => ({
  sendTransaction: vi.fn(),
}));

vi.mock('@/helpers/alert', () => ({
  WrappedAlert: { alert: vi.fn() },
}));

vi.mock('@/state/performance/performance', () => ({
  executeFn: (fn: (...args: unknown[]) => unknown) => fn,
  Screens: { SEND: 'Send', SEND_ENS: 'SendENS' },
  TimeToSignOperation: {},
}));

vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  backendNetworksActions: { disableSponsorshipUntilNextFetch: vi.fn() },
  useBackendNetworksStore: { getState: () => ({ getNeedsL1SecurityFeeChains: () => [] }) },
}));

vi.mock('@/state/pendingTransactions/addNewTransaction', () => ({
  addNewTransaction: vi.fn(),
}));

vi.mock('@/state/nonces', () => ({ getNextNonce: vi.fn() }));
vi.mock('@/state/nfts/nfts', () => ({ useNftsStore: { getState: vi.fn() } }));
vi.mock('@/features/wallet/data/loadWallet', () => ({ loadWallet: vi.fn() }));
vi.mock('@/navigation/Navigation', () => ({ useNavigation: vi.fn() }));
vi.mock('@/components/rainbow-toast/useRainbowToastEnabled', () => ({ useRainbowToastEnabled: vi.fn() }));
vi.mock('@/features/transfer/utils/trackSentTransaction', () => ({ trackSentTransaction: vi.fn() }));
vi.mock('@/features/delegation/utils/sponsoredCalls', () => ({ isInsufficientSponsorBalanceError: vi.fn() }));
vi.mock('@/features/hardware-wallet/state/hardwareWalletTxState', () => ({ setHardwareWalletTxError: vi.fn() }));
vi.mock('@/resources/addys/interactions', () => ({ interactionsCountQueryKey: vi.fn() }));
vi.mock('@/navigation/routesNames', () => ({ default: {} }));
vi.mock('../utils/sponsoredSend', () => ({ executeSponsoredSend: vi.fn() }));
vi.mock('../utils/sponsoredSendExecution', () => ({ executeSponsoredSendIfAvailable: vi.fn() }));

const NATIVE_ADDRESS = '0x0000000000000000000000000000000000000000';
const TOKEN_ADDRESS = '0x5555555555555555555555555555555555555555';
const ACCOUNT = '0x1111111111111111111111111111111111111111';
const FRESH_RECIPIENT = '0x4444444444444444444444444444444444444444';
const NEW_ACCOUNT_TRANSFER_GAS = '204600';

const nativeAsset = {
  address: NATIVE_ADDRESS,
  chainId: ChainId.mainnet,
  decimals: 18,
  name: 'Ether',
  network: 'mainnet',
  symbol: 'ETH',
  uniqueId: 'eth',
} satisfies ParsedAddressAsset;

const tokenAsset = {
  ...nativeAsset,
  address: TOKEN_ADDRESS,
  name: 'Token',
  symbol: 'TKN',
  uniqueId: 'token',
} satisfies ParsedAddressAsset;

const mockEstimateGasLimit = vi.mocked(estimateGasLimit);
const mockCreateSignableTransaction = vi.mocked(createSignableTransaction);
const mockSendTransaction = vi.mocked(sendTransaction);

function submit(asset: ParsedAddressAsset, storedGasLimit = '21000') {
  const updateTxFee = vi.fn();
  const updateTxFeeForOptimism = vi.fn();
  const result = submitPaidSend({
    accountAddress: ACCOUNT,
    amount: '0.5',
    chainId: ChainId.mainnet,
    chainName: 'mainnet',
    gasLimit: storedGasLimit,
    provider: {} as StaticJsonRpcProvider,
    screen: 'Send' as Parameters<typeof submitPaidSend>[0]['screen'],
    selectedAddressAsset: asset,
    selectedGasFee: {} as Parameters<typeof submitPaidSend>[0]['selectedGasFee'],
    toAddress: FRESH_RECIPIENT,
    txDetails: { asset, chainId: ChainId.mainnet, from: ACCOUNT, nonce: 3, to: FRESH_RECIPIENT },
    updateTxFee,
    updateTxFeeForOptimism,
    wallet: {} as Parameters<typeof submitPaidSend>[0]['wallet'],
  });
  return { result, updateTxFee };
}

describe('submitPaidSend gas limit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateSignableTransaction.mockImplementation(async tx => ({
      chainId: tx.chainId,
      data: '0x',
      from: tx.from,
      gasLimit: tx.gasLimit.toString(),
      maxFeePerGas: '0x3b9aca00',
      maxPriorityFeePerGas: '0x5f5e100',
      nonce: tx.nonce,
      to: tx.to,
      value: '0x6f05b59d3b20000',
    }));
    mockSendTransaction.mockResolvedValue({ result: { hash: '0xhash', nonce: 3 } } as Awaited<ReturnType<typeof sendTransaction>>);
  });

  it('does not sign or send a native transfer when its estimate fails', async () => {
    mockEstimateGasLimit.mockRejectedValue(new Error('rpc unavailable'));

    const { result } = submit(nativeAsset);

    await expect(result).resolves.toBe(false);
    expect(mockCreateSignableTransaction).not.toHaveBeenCalled();
    expect(mockSendTransaction).not.toHaveBeenCalled();
    expect(addNewTransaction).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it('does not sign or send a native transfer when its estimate returns nothing', async () => {
    mockEstimateGasLimit.mockResolvedValue(null);

    const { result } = submit(nativeAsset);

    await expect(result).resolves.toBe(false);
    expect(mockCreateSignableTransaction).not.toHaveBeenCalled();
    expect(mockSendTransaction).not.toHaveBeenCalled();
  });

  it('re-estimates a native transfer at submit and signs it with the fresh estimate', async () => {
    mockEstimateGasLimit.mockResolvedValue(NEW_ACCOUNT_TRANSFER_GAS);

    const { result, updateTxFee } = submit(nativeAsset);

    await expect(result).resolves.toBe(true);
    expect(mockEstimateGasLimit).toHaveBeenCalledWith(
      { address: ACCOUNT, amount: '0.5', asset: nativeAsset, recipient: FRESH_RECIPIENT },
      false,
      expect.anything(),
      ChainId.mainnet
    );
    expect(mockCreateSignableTransaction).toHaveBeenCalledWith(expect.objectContaining({ gasLimit: NEW_ACCOUNT_TRANSFER_GAS }));
    expect(mockSendTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ transaction: expect.objectContaining({ gasLimit: NEW_ACCOUNT_TRANSFER_GAS }) })
    );
    expect(updateTxFee).toHaveBeenCalledWith(NEW_ACCOUNT_TRANSFER_GAS, null);
  });

  it('keeps a higher stored limit for a native transfer', async () => {
    mockEstimateGasLimit.mockResolvedValue('21000');

    const { result } = submit(nativeAsset, '30000');

    await expect(result).resolves.toBe(true);
    expect(mockSendTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ transaction: expect.objectContaining({ gasLimit: '30000' }) })
    );
  });

  it('still falls back to the stored limit for token transfers when the padded estimate fails', async () => {
    mockEstimateGasLimit.mockRejectedValue(new Error('rpc unavailable'));

    const { result } = submit(tokenAsset, '65000');

    await expect(result).resolves.toBe(true);
    expect(mockEstimateGasLimit).toHaveBeenCalledWith(expect.anything(), true, expect.anything(), ChainId.mainnet);
    expect(mockSendTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ transaction: expect.objectContaining({ gasLimit: '65000' }) })
    );
  });
});
