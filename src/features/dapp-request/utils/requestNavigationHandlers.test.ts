import { type EthereumAction, type RequestMessage } from '@coinbase/mobile-wallet-protocol-host';
import { beforeEach, expect, it, vi } from 'vitest';

import networkFixture from '@/features/network/__fixtures__/networks.json';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId, type BackendNetwork } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';

import { handleMobileWalletProtocolRequest } from './requestNavigationHandlers';

vi.mock('@coinbase/mobile-wallet-protocol-host', () => import('@coinbase/mobile-wallet-protocol-host/src/action/action'));
vi.mock('@/components/toasts/WalletConnectToast', () => ({}));
vi.mock('@/features/wallet-connect/handlers/handleSessionRequestResponse', () => ({}));
vi.mock('@/features/wallet-connect/stores/walletConnectRequestsStore', () => ({}));
vi.mock('@/features/wallet/utils/watchingAlert', () => ({}));
vi.mock('@/handlers/imgix', () => ({}));
vi.mock('@/state/wallets/walletsStore', () => ({ getAccountAddress: () => '0x123', getIsReadOnlyWallet: () => false }));
vi.mock('@/navigation/Navigation', () => ({ default: { handleAction: vi.fn() } }));
vi.mock('@/features/network/constants/networks.json', () => import('@/features/network/__fixtures__/networks.json'));

const ethereum = networkFixture.networks[0] as BackendNetwork;
const actions: EthereumAction[] = [
  { method: 'personal_sign', params: { address: '0x123', message: 'Hello' } },
  { method: 'eth_signTypedData_v4', params: { address: '0x123', typedDataJson: '{}' } },
  {
    method: 'eth_sendTransaction',
    params: {
      fromAddress: '0x123',
      toAddress: '0x456',
      weiValue: '0',
      data: '0x',
      nonce: 0,
      gasPriceInWei: null,
      maxFeePerGas: null,
      maxPriorityFeePerGas: null,
      gasLimit: null,
      chainId: '1',
    },
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  useBackendNetworksStore.setState({
    backendNetworks: [
      ethereum,
      { ...ethereum, id: String(ChainId.sepolia), testnet: true },
      ...(networkFixture.networks.slice(1) as BackendNetwork<SupportedChainId>[]),
    ],
  });
  vi.mocked(Navigation.handleAction).mockImplementation((...args) => {
    // Complete an erroneously opened sheet too, so the rejection test fails without hanging.
    if (args[0] === Routes.CONFIRM_REQUEST) void args[1].onSuccess?.('signed');
  });
});

async function handle(action: EthereumAction, networkId?: number) {
  const request: RequestMessage = {
    uuid: 'request',
    version: '1',
    sender: 'client',
    callbackUrl: 'client://',
    account: networkId === undefined ? undefined : { chain: 'eth', networkId, address: '0x123' },
    actions: [{ ...action, id: 1, kind: 'request', optional: false }],
  };
  const rejectAction = vi.fn().mockResolvedValue(true);
  const approveAction = vi.fn().mockResolvedValue(true);
  const result = await handleMobileWalletProtocolRequest({
    request,
    session: null,
    rejectAction,
    approveAction,
    fetchClientAppMetadata: vi.fn(),
    isClientAppVerified: vi.fn(),
    approveHandshake: vi.fn(),
    rejectHandshake: vi.fn(),
  });
  return { result, request, rejectAction, approveAction };
}

it.each(actions)('rejects $method on Solana before opening the signing sheet', async action => {
  const { result, request, rejectAction, approveAction } = await handle(action, SOLANA_CHAIN_ID);
  expect(result).toBe(false);
  expect(rejectAction).toHaveBeenCalledWith(request.actions[0], { message: 'Unsupported chain', code: 4001 });
  expect(Navigation.handleAction).not.toHaveBeenCalled();
  expect(approveAction).not.toHaveBeenCalled();
});

it('rejects an unknown network before opening the signing sheet', async () => {
  const { result, rejectAction } = await handle(actions[0], 999999);
  expect(result).toBe(false);
  expect(rejectAction).toHaveBeenCalledOnce();
  expect(Navigation.handleAction).not.toHaveBeenCalled();
});

it.each([ChainId.mainnet, ChainId.sepolia, undefined])('preserves EVM signing and the default chain (%s)', async chainId => {
  const { result, rejectAction, approveAction } = await handle(actions[0], chainId);
  expect(result).toBe(true);
  expect(rejectAction).not.toHaveBeenCalled();
  expect(approveAction).toHaveBeenCalledOnce();
  expect(Navigation.handleAction).toHaveBeenCalledWith(
    Routes.CONFIRM_REQUEST,
    expect.objectContaining({
      chainId: chainId ?? ChainId.mainnet,
      transactionDetails: expect.objectContaining({
        chainId: chainId ?? ChainId.mainnet,
        payload: { method: 'personal_sign', params: ['Hello', '0x123'] },
      }),
    })
  );
});
