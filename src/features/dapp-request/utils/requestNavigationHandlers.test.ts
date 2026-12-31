import {
  type EthereumAction,
  type EthereumRequestAction,
  type HandshakeAction,
  type RequestAction,
  type RequestMessage,
} from '@coinbase/mobile-wallet-protocol-host';
import { getIcapAddress } from '@ethersproject/address';
import { getAddress } from 'viem';
import { beforeEach, describe, expect, test, vi, type Mock } from 'vitest';

import { RequestSource, type RequestData } from '@/features/dapp-request/types';
import networkFixture from '@/features/network/__fixtures__/networks.json';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId, type BackendNetwork } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import walletTypes from '@/helpers/walletTypes';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { getAccountAddress, getIsReadOnlyWallet, getWalletWithAccount } from '@/state/wallets/walletsStore';

import { handleDappBrowserRequest, handleMobileWalletProtocolRequest } from './requestNavigationHandlers';

vi.mock('@coinbase/mobile-wallet-protocol-host', () => import('@coinbase/mobile-wallet-protocol-host/src/action/action'));
vi.mock('@/components/toasts/WalletConnectToast', () => ({
  hideWalletConnectToast: vi.fn(),
}));
vi.mock('@/config/debug', () => ({
  enableActionsOnReadOnlyWallet: false,
}));
vi.mock('@/features/network/constants/networks.json', () => import('@/features/network/__fixtures__/networks.json'));
vi.mock('@/features/wallet-connect/handlers/handleSessionRequestResponse', () => ({
  handleSessionRequestResponse: vi.fn(),
}));
vi.mock('@/features/wallet-connect/stores/walletConnectRequestsStore', () => ({
  removeWalletConnectRequest: vi.fn(),
}));
vi.mock('@/features/wallet/utils/watchingAlert', () => ({
  watchingAlert: vi.fn(),
}));
vi.mock('@/handlers/imgix', () => ({
  maybeSignUri: vi.fn(),
}));
vi.mock('@/logger', () => ({
  RainbowError: class RainbowError extends Error {},
  logger: {
    debug: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
  },
}));
vi.mock('@/navigation/Navigation', () => ({
  default: { handleAction: vi.fn(), replace: vi.fn() },
  getActiveRoute: vi.fn(),
}));
vi.mock('@/state/wallets/walletsStore', () => ({
  getAccountAddress: vi.fn(),
  getIsReadOnlyWallet: vi.fn(),
  getWalletWithAccount: vi.fn(),
}));

const ethereum = networkFixture.networks[0] as BackendNetwork;

const defaultAccount = getAddress('0x7a250d5630b4cf539739df2c5dacb4c659f2488d');
const ownedAccount = getAddress('0xd8da6bf26964af9d7eed9e03e53415d37aa96045');
const otherAccount = getAddress('0xab5801a7d398351b8be11c439e05c5b3259aec9b');
const nonHexAccount = getIcapAddress(ownedAccount);

const mockGetAccountAddress = getAccountAddress as Mock;
const mockGetIsReadOnlyWallet = getIsReadOnlyWallet as Mock;
const mockGetWalletWithAccount = getWalletWithAccount as Mock;
const mockHandleAction = Navigation.handleAction as Mock;

const approveAction = vi.fn<(action: RequestAction, result: { value: string }) => Promise<boolean>>();
const rejectAction = vi.fn<(action: RequestAction, error: { message: string; code: number }) => Promise<boolean>>();

beforeEach(() => {
  vi.resetAllMocks();
  useBackendNetworksStore.setState({
    backendNetworks: [
      ethereum,
      { ...ethereum, id: String(ChainId.base) },
      { ...ethereum, id: String(ChainId.sepolia), testnet: true },
      ...(networkFixture.networks.slice(1) as BackendNetwork<SupportedChainId>[]),
    ],
  });

  mockGetAccountAddress.mockReturnValue(defaultAccount);
  mockGetIsReadOnlyWallet.mockReturnValue(false);
  // Like the real store: a wallet only for accounts the app holds, compared without case.
  mockGetWalletWithAccount.mockImplementation((address: unknown) =>
    [defaultAccount, ownedAccount].some(owned => owned.toLowerCase() === String(address).toLowerCase())
      ? { type: walletTypes.mnemonic }
      : undefined
  );
});

// Like the SDK: the response is sent, ending the batch, once every action has an answer or a required one is rejected.
function answerLikeSdk(actions: EthereumRequestAction[]) {
  const answered = new Set<number>();
  // Whether the batch still has unanswered actions.
  const recordAnswer = (action: RequestAction) => {
    answered.add(action.id);
    return answered.size < actions.length;
  };
  approveAction.mockImplementation(async action => recordAnswer(action));
  rejectAction.mockImplementation(async action => recordAnswer(action) && action.optional);
}

function ethereumAction(action: EthereumAction, { optional = false, id = 1 } = {}): EthereumRequestAction {
  return { ...action, id, kind: 'request', optional };
}

function sendTransactionAction(params: Partial<Extract<EthereumAction, { method: 'eth_sendTransaction' }>['params']> = {}) {
  return ethereumAction({
    method: 'eth_sendTransaction',
    params: {
      fromAddress: ownedAccount,
      toAddress: otherAccount,
      weiValue: '0',
      data: '0x',
      nonce: 0,
      gasPriceInWei: null,
      maxFeePerGas: null,
      maxPriorityFeePerGas: null,
      gasLimit: null,
      chainId: '1',
      ...params,
    },
  });
}

// A request on an established session: the handshake happened in an earlier message.
function handleRequest(...actions: EthereumRequestAction[]) {
  return handleRequestOnNetwork(ChainId.mainnet, ...actions);
}

function handleRequestOnNetwork(networkId: number | undefined, ...actions: EthereumRequestAction[]) {
  answerLikeSdk(actions);
  const request: RequestMessage = {
    uuid: 'request-uuid',
    version: '1',
    sender: 'sender',
    callbackUrl: 'https://dapp.example/callback',
    account: networkId === undefined ? undefined : { chain: 'eth', networkId, address: defaultAccount },
    actions,
  };
  return handleMobileWalletProtocolRequest({
    request,
    session: null,
    fetchClientAppMetadata: vi.fn(),
    isClientAppVerified: vi.fn(),
    approveHandshake: vi.fn(),
    rejectHandshake: vi.fn(),
    approveAction,
    rejectAction,
  });
}

describe('handleMobileWalletProtocolRequest', () => {
  test.each<EthereumAction>([
    { method: 'personal_sign', params: { address: ownedAccount, message: 'Hello' } },
    {
      method: 'eth_signTypedData_v4',
      params: {
        address: ownedAccount,
        typedDataJson: JSON.stringify({
          domain: { name: 'Example' },
          primaryType: 'Mail',
          types: { EIP712Domain: [{ name: 'name', type: 'string' }], Mail: [{ name: 'contents', type: 'string' }] },
          message: { contents: 'hello' },
        }),
      },
    },
    sendTransactionAction(),
  ])('rejects $method on Solana before opening the signing sheet', async action => {
    const requestAction = ethereumAction(action);
    await expect(handleRequestOnNetwork(SOLANA_CHAIN_ID, requestAction)).resolves.toBe(false);
    expect(rejectAction).toHaveBeenCalledExactlyOnceWith(requestAction, { message: 'Unsupported chain', code: 4001 });
    expect(mockHandleAction).not.toHaveBeenCalled();
    expect(approveAction).not.toHaveBeenCalled();
  });

  test('rejects an unknown network before opening the signing sheet', async () => {
    const action = ethereumAction({ method: 'personal_sign', params: { address: ownedAccount, message: 'Hello' } });
    await expect(handleRequestOnNetwork(999999, action)).resolves.toBe(false);
    expect(rejectAction).toHaveBeenCalledExactlyOnceWith(action, { message: 'Unsupported chain', code: 4001 });
    expect(mockHandleAction).not.toHaveBeenCalled();
  });

  test.each([ChainId.mainnet, ChainId.sepolia, undefined])('preserves EVM signing and the default chain (%s)', async chainId => {
    const action = ethereumAction({ method: 'personal_sign', params: { address: ownedAccount, message: 'Hello' } });
    const result = handleRequestOnNetwork(chainId, action);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
    const [route, params] = mockHandleAction.mock.calls[0];
    expect(route).toBe(Routes.CONFIRM_REQUEST);
    expect(params.chainId).toBe(chainId ?? ChainId.mainnet);
    expect(params.transactionDetails).toMatchObject({
      chainId: chainId ?? ChainId.mainnet,
      payload: { method: 'personal_sign', params: ['Hello', ownedAccount] },
    });
    await params.onSuccess('signed');
    await expect(result).resolves.toBe(false);
    expect(rejectAction).not.toHaveBeenCalled();
    expect(approveAction).toHaveBeenCalledOnce();
  });

  test('continues after an optional unsupported-chain rejection and signs on the approved EVM network', async () => {
    const optionalAction = ethereumAction(
      { method: 'personal_sign', params: { address: ownedAccount, message: 'Hello' } },
      { optional: true }
    );
    const switchChainAction = ethereumAction({ method: 'wallet_switchEthereumChain', params: { chainId: '0x1' } }, { id: 2 });
    const transaction = { ...sendTransactionAction(), id: 3 };
    const result = handleRequestOnNetwork(SOLANA_CHAIN_ID, optionalAction, switchChainAction, transaction);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
    expect(rejectAction).toHaveBeenCalledExactlyOnceWith(optionalAction, { message: 'Unsupported chain', code: 4001 });
    expect(mockHandleAction.mock.calls[0][1].chainId).toBe(ChainId.mainnet);
    await mockHandleAction.mock.calls[0][1].onSuccess('0xhash');
    await expect(result).resolves.toBe(false);
    expect(approveAction).toHaveBeenCalledWith(transaction, { value: JSON.stringify('0xhash') });
  });

  test('rejects typed data for an account that is not a 0x address without opening the signing sheet', async () => {
    const typedDataJson = JSON.stringify({
      domain: { name: 'Example', chainId: 1 },
      primaryType: 'Mail',
      types: { EIP712Domain: [{ name: 'name', type: 'string' }], Mail: [{ name: 'contents', type: 'string' }] },
      message: { contents: 'hello' },
    });
    const action = ethereumAction({ method: 'eth_signTypedData_v4', params: { address: nonHexAccount, typedDataJson } });

    await expect(handleRequest(action)).resolves.toBe(false);

    expect(rejectAction).toHaveBeenCalledExactlyOnceWith(action, { message: 'Invalid request params', code: -32602 });
    expect(mockHandleAction).not.toHaveBeenCalled();

    // The same typed data for the owned 0x account opens the sheet: only the account made it invalid.
    void handleRequest(ethereumAction({ method: 'eth_signTypedData_v4', params: { address: ownedAccount, typedDataJson } }));
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
  });

  test('opens the signing sheet for the sending account rather than the selected account', async () => {
    const action = sendTransactionAction();

    const result = handleRequest(action);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());

    const [route, params] = mockHandleAction.mock.calls[0];
    expect(route).toBe(Routes.CONFIRM_REQUEST);
    expect(params.transactionDetails.address).toBe(ownedAccount);
    expect(params.address).toBe(ownedAccount);
    expect(params.transactionDetails.payload).toEqual({
      method: 'eth_sendTransaction',
      params: [expect.objectContaining({ from: ownedAccount, to: otherAccount, value: '0', data: '0x' })],
    });
    expect(mockGetWalletWithAccount).toHaveBeenCalledWith(ownedAccount);

    await params.onSuccess('0xhash');
    await expect(result).resolves.toBe(false);
    expect(approveAction).toHaveBeenCalledExactlyOnceWith(action, { value: JSON.stringify('0xhash') });
    expect(rejectAction).not.toHaveBeenCalled();
  });

  test('rejects a transaction whose recipient is a name instead of an address', async () => {
    const action = sendTransactionAction({ toAddress: 'vitalik.eth' });

    await expect(handleRequest(action)).resolves.toBe(false);

    expect(rejectAction).toHaveBeenCalledExactlyOnceWith(action, { message: 'Invalid request params', code: -32602 });
    expect(mockHandleAction).not.toHaveBeenCalled();
  });

  test('rejects invalid params the same way whether or not the app holds the account', async () => {
    for (const fromAddress of [ownedAccount, otherAccount]) {
      vi.clearAllMocks();
      const action = sendTransactionAction({ fromAddress, toAddress: 'vitalik.eth' });

      await expect(handleRequest(action)).resolves.toBe(false);

      expect(rejectAction).toHaveBeenCalledExactlyOnceWith(action, { message: 'Invalid request params', code: -32602 });
      expect(mockGetWalletWithAccount).not.toHaveBeenCalled();
    }
  });

  test('opens the signing sheet with the checksummed account when the dapp sends it in lowercase', async () => {
    const action = sendTransactionAction({ fromAddress: ownedAccount.toLowerCase() });

    void handleRequest(action);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());

    const [, params] = mockHandleAction.mock.calls[0];
    expect(params.address).toBe(ownedAccount);
    expect(params.transactionDetails.address).toBe(ownedAccount);
  });

  test('continues with the next action after the user approves one', async () => {
    const action = sendTransactionAction();
    const switchChainAction = ethereumAction({ method: 'wallet_switchEthereumChain', params: { chainId: '0x1' } }, { id: 2 });

    const result = handleRequest(action, switchChainAction);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
    await mockHandleAction.mock.calls[0][1].onSuccess('0xhash');
    await result;

    expect(approveAction).toHaveBeenNthCalledWith(1, action, { value: JSON.stringify('0xhash') });
    expect(approveAction).toHaveBeenNthCalledWith(2, switchChainAction, { value: 'null' });
  });

  test('lets the batch continue after the user cancels an optional action', async () => {
    const optionalAction = { ...sendTransactionAction(), optional: true };
    const switchChainAction = ethereumAction({ method: 'wallet_switchEthereumChain', params: { chainId: '0x1' } }, { id: 2 });

    const result = handleRequest(optionalAction, switchChainAction);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
    await mockHandleAction.mock.calls[0][1].onCancel();

    await expect(result).resolves.toBe(true);
    expect(rejectAction).toHaveBeenCalledExactlyOnceWith(optionalAction, { message: expect.any(String), code: 4001 });
    expect(approveAction).toHaveBeenCalledWith(switchChainAction, { value: 'null' });
  });

  test('ends the batch when the user cancels a required action', async () => {
    const action = sendTransactionAction();
    const switchChainAction = ethereumAction({ method: 'wallet_switchEthereumChain', params: { chainId: '0x1' } }, { id: 2 });

    const result = handleRequest(action, switchChainAction);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
    await mockHandleAction.mock.calls[0][1].onCancel(new Error('Request failed'));

    await expect(result).resolves.toBe(false);
    expect(rejectAction).toHaveBeenCalledExactlyOnceWith(action, { message: 'Request failed', code: 4001 });
    expect(approveAction).not.toHaveBeenCalled();
  });

  test('does not sign a transaction on another network after an optional chain switch was refused', async () => {
    const switchChainAction = ethereumAction({ method: 'wallet_switchEthereumChain', params: { chainId: '0xaa36a7' } }, { optional: true });
    const transaction = { ...sendTransactionAction({ chainId: '11155111' }), id: 2 };

    await expect(handleRequest(switchChainAction, transaction)).resolves.toBe(false);

    expect(rejectAction).toHaveBeenNthCalledWith(1, switchChainAction, { message: 'Unsupported chain', code: 4001 });
    expect(rejectAction).toHaveBeenNthCalledWith(2, transaction, { message: 'Invalid request params', code: -32602 });
    expect(mockHandleAction).not.toHaveBeenCalled();
  });

  test('signs a transaction on the network an approved switch in the same batch moved to', async () => {
    const switchChainAction = ethereumAction({ method: 'wallet_switchEthereumChain', params: { chainId: '0x2105' } });
    const transaction = { ...sendTransactionAction({ chainId: String(ChainId.base) }), id: 2 };

    void handleRequest(switchChainAction, transaction);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());

    expect(approveAction).toHaveBeenCalledWith(switchChainAction, { value: 'null' });
    expect(mockHandleAction.mock.calls[0][1].chainId).toBe(ChainId.base);
    expect(mockHandleAction.mock.calls[0][1].transactionDetails.chainId).toBe(ChainId.base);
  });

  test('refuses a transaction declaring the original network after an approved switch', async () => {
    const switchChainAction = ethereumAction({ method: 'wallet_switchEthereumChain', params: { chainId: '0x2105' } });
    const transaction = { ...sendTransactionAction({ chainId: '1' }), id: 2 };

    await expect(handleRequest(switchChainAction, transaction)).resolves.toBe(false);

    expect(rejectAction).toHaveBeenCalledExactlyOnceWith(transaction, { message: 'Invalid request params', code: -32602 });
    expect(mockHandleAction).not.toHaveBeenCalled();
  });

  test('signs a transaction in the handshake batch on the network the user approved', async () => {
    const approveHandshake = vi.fn().mockResolvedValue(true);
    const handshake: HandshakeAction = { kind: 'handshake', appId: 'https://dapp.example', callback: 'https://dapp.example/callback' };
    const transaction = { ...sendTransactionAction({ chainId: String(ChainId.base) }), id: 2 };

    void handleMobileWalletProtocolRequest({
      request: {
        uuid: 'handshake-uuid',
        version: '1',
        sender: 'sender',
        callbackUrl: 'https://dapp.example/callback',
        actions: [handshake, transaction],
      },
      session: null,
      fetchClientAppMetadata: vi.fn().mockResolvedValue(null),
      isClientAppVerified: vi.fn(),
      approveHandshake,
      rejectHandshake: vi.fn(),
      approveAction,
      rejectAction,
    });
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
    expect(mockHandleAction.mock.calls[0][0]).toBe(Routes.WALLET_CONNECT_APPROVAL_SHEET);
    await mockHandleAction.mock.calls[0][1].callback(true, ChainId.base, ownedAccount);

    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledTimes(2));
    const [route, params] = mockHandleAction.mock.calls[1];
    expect(route).toBe(Routes.CONFIRM_REQUEST);
    expect(params.chainId).toBe(ChainId.base);
  });

  test('ends the batch instead of hanging when the approval cannot be sent', async () => {
    approveAction.mockRejectedValueOnce(new Error('No session found'));
    const action = sendTransactionAction();

    const result = handleRequest(action);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
    await mockHandleAction.mock.calls[0][1].onSuccess('0xhash');

    await expect(result).resolves.toBe(false);
  });

  test('ends the batch instead of hanging when the response cannot be sent', async () => {
    rejectAction.mockRejectedValueOnce(new Error('No session found'));
    const action = sendTransactionAction();

    const result = handleRequest(action);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
    await mockHandleAction.mock.calls[0][1].onCancel();

    await expect(result).resolves.toBe(false);
  });

  test('accepts a transaction declaring the request network in decimal or hex', async () => {
    for (const chainId of [String(ChainId.base), '0x2105', '', undefined as unknown as string]) {
      vi.clearAllMocks();
      void handleRequestOnNetwork(ChainId.base, sendTransactionAction({ chainId }));
      await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
      expect(mockHandleAction.mock.calls[0][1].chainId).toBe(ChainId.base);
    }
  });

  test('rejects a request for an account with no wallet in the app', async () => {
    mockGetWalletWithAccount.mockReturnValue(undefined);
    const action = sendTransactionAction();

    await expect(handleRequest(action)).resolves.toBe(false);

    expect(rejectAction).toHaveBeenCalledExactlyOnceWith(action, { message: 'No signing wallet for this address', code: 4100 });
    expect(mockHandleAction).not.toHaveBeenCalled();
  });

  test('continues with the next action when a rejected optional action lets the batch continue', async () => {
    const optionalAction = { ...sendTransactionAction({ toAddress: 'vitalik.eth' }), optional: true };
    const switchChainAction = ethereumAction({ method: 'wallet_switchEthereumChain', params: { chainId: '0x1' } }, { id: 2 });

    await expect(handleRequest(optionalAction, switchChainAction)).resolves.toBe(true);

    expect(rejectAction).toHaveBeenCalledWith(optionalAction, { message: 'Invalid request params', code: -32602 });
    expect(approveAction).toHaveBeenCalledWith(switchChainAction, { value: 'null' });
  });

  test('stops the batch when a required action is rejected', async () => {
    const action = sendTransactionAction({ toAddress: 'vitalik.eth' });
    const switchChainAction = ethereumAction({ method: 'wallet_switchEthereumChain', params: { chainId: '0x1' } }, { id: 2 });

    await expect(handleRequest(action, switchChainAction)).resolves.toBe(false);

    expect(rejectAction).toHaveBeenCalledOnce();
    expect(approveAction).not.toHaveBeenCalled();
  });
});

describe('handleDappBrowserRequest', () => {
  function browserRequest(method: string, params: unknown[]): RequestData {
    return {
      dappName: 'Dapp',
      dappUrl: 'https://dapp.example',
      imageUrl: undefined,
      address: ownedAccount,
      chainId: ChainId.mainnet,
      payload: { method, params },
    };
  }

  test('rejects a personal message that names another account', async () => {
    await expect(handleDappBrowserRequest(browserRequest('personal_sign', ['0x6869', otherAccount]))).rejects.toThrow(
      'Invalid request params'
    );
    expect(mockHandleAction).not.toHaveBeenCalled();
  });

  test('rejects a transaction that carries calldata only in input', async () => {
    const request = browserRequest('eth_sendTransaction', [{ from: ownedAccount, to: otherAccount, input: '0x12345678' }]);

    await expect(handleDappBrowserRequest(request)).rejects.toThrow('Invalid request params');
    expect(mockHandleAction).not.toHaveBeenCalled();
  });

  test('opens the signing sheet for a valid request and resolves with the signed result', async () => {
    const request = browserRequest('personal_sign', ['0x6869', ownedAccount]);

    const result = handleDappBrowserRequest(request);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());

    const [route, params] = mockHandleAction.mock.calls[0];
    expect(route).toBe(Routes.CONFIRM_REQUEST);
    expect(params).toMatchObject({
      transactionDetails: request,
      address: ownedAccount,
      chainId: ChainId.mainnet,
      source: RequestSource.BROWSER,
    });

    params.onSuccess('0xsignature');
    await expect(result).resolves.toBe('0xsignature');
  });
});
