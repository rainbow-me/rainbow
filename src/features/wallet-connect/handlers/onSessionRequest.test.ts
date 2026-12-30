import { getIcapAddress } from '@ethersproject/address';
import type { SignClientTypes } from '@walletconnect/types';
import { getAddress } from 'viem';
import { beforeEach, describe, expect, test, vi, type Mock } from 'vitest';

import { handleWalletConnectRequest } from '@/features/dapp-request/utils/requestNavigationHandlers';
import WalletTypes from '@/helpers/walletTypes';
import { getWalletWithAccount } from '@/state/wallets/walletsStore';

import { showErrorSheet } from '../components/showErrorSheet';
import { getWalletKitClient } from '../services/client';
import { addNewWalletConnectRequest } from '../stores/walletConnectRequestsStore';
import { onSessionRequest } from './onSessionRequest';

vi.mock('@/analytics', () => ({
  analytics: {
    event: { wcRequestFailed: 'wcRequestFailed', wcShowingSigningRequest: 'wcShowingSigningRequest' },
    track: vi.fn(),
  },
}));
vi.mock('@/logger', () => ({
  RainbowError: class RainbowError extends Error {},
  logger: {
    DebugContext: { walletconnect: 'walletconnect' },
    debug: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
  },
}));
vi.mock('@/features/dapp-request/utils/requestNavigationHandlers', () => ({
  handleWalletConnectRequest: vi.fn(),
}));
vi.mock('@/features/dapp/resources/dapp', () => ({
  getCachedDappMetadata: vi.fn(),
}));
vi.mock('@/handlers/imgix', () => ({
  maybeSignUri: vi.fn(),
}));
vi.mock('@/navigation/Navigation', () => ({
  default: { handleAction: vi.fn() },
}));
vi.mock('@/state/wallets/walletsStore', () => ({
  getWalletWithAccount: vi.fn(),
}));
vi.mock('../components/showErrorSheet', () => ({
  showErrorSheet: vi.fn(),
}));
vi.mock('../services/client', () => ({
  getWalletKitClient: vi.fn(),
}));
vi.mock('../services/pair', () => ({
  maybeGoBackAndClearHasPendingRedirect: vi.fn(),
  setHasPendingDeeplinkPendingRedirect: vi.fn(),
}));
vi.mock('../stores/walletConnectRequestsStore', () => ({
  addNewWalletConnectRequest: vi.fn(),
}));

const INVALID_PARAMS = -32602;

const sessionAccount = getAddress('0x5b38da6a701c568545dcfcb03fcb875f56beddc4');
const otherOwnedAccount = getAddress('0xab8483f64d9c6d1ecf9b849ae677dd3315835cb2');
const nonHexAccount = getIcapAddress(sessionAccount);
const recipient = getAddress('0x4b20993bc481177ec7e8f571cecae8a9e22c02db');

const typedData = {
  domain: { name: 'Example', chainId: 1 },
  message: { contents: 'hello' },
  primaryType: 'Mail',
  types: { EIP712Domain: [{ name: 'name', type: 'string' }], Mail: [{ name: 'contents', type: 'string' }] },
};

const session = {
  topic: 't',
  namespaces: { eip155: { accounts: [`eip155:1:${sessionAccount.toLowerCase()}`] } },
  peer: { metadata: { url: 'https://dapp.example', name: 'Example Dapp', icons: ['https://dapp.example/icon.png'] } },
};

const mockAddNewWalletConnectRequest = addNewWalletConnectRequest as Mock;
const mockGetActiveSessions = vi.fn();
const mockGetWalletKitClient = getWalletKitClient as Mock;
const mockGetWalletWithAccount = getWalletWithAccount as Mock;
const mockHandleWalletConnectRequest = handleWalletConnectRequest as Mock;
const mockRespondSessionRequest = vi.fn();
const mockShowErrorSheet = showErrorSheet as Mock;

beforeEach(() => {
  vi.resetAllMocks();

  mockGetActiveSessions.mockReturnValue({ t: session });
  mockRespondSessionRequest.mockResolvedValue(undefined);
  mockGetWalletKitClient.mockResolvedValue({
    getActiveSessions: mockGetActiveSessions,
    respondSessionRequest: mockRespondSessionRequest,
  });
  mockAddNewWalletConnectRequest.mockReturnValue(true);
  mockGetWalletWithAccount.mockReturnValue({ type: WalletTypes.mnemonic });
});

describe('onSessionRequest', () => {
  test.each([
    ['account first', [nonHexAccount, typedData]],
    ['account second', [typedData, nonHexAccount]],
  ])('rejects typed data naming a non-hex account (%s)', async (_, params) => {
    await onSessionRequest(buildEvent('eth_signTypedData_v4', params));

    expectRejectedAsInvalidParams();
    expect(mockShowErrorSheet).toHaveBeenCalledTimes(1);
    expect(mockHandleWalletConnectRequest).not.toHaveBeenCalled();
    expect(mockGetWalletWithAccount).not.toHaveBeenCalled();
  });

  test('rejects a message signed by an owned account the session did not approve, without looking up its wallet', async () => {
    mockGetWalletWithAccount.mockImplementation(address => (address === otherOwnedAccount ? { type: WalletTypes.mnemonic } : undefined));

    await onSessionRequest(buildEvent('personal_sign', ['0x68656c6c6f', otherOwnedAccount]));

    expectRejectedAsInvalidParams();
    expect(mockGetWalletWithAccount).not.toHaveBeenCalled();
    expect(mockHandleWalletConnectRequest).not.toHaveBeenCalled();
  });

  test('rejects typed data that is not a JSON object, without opening the signing request', async () => {
    await onSessionRequest(buildEvent('eth_signTypedData_v4', [sessionAccount, 'not json']));

    expectRejectedAsInvalidParams();
    expect(mockHandleWalletConnectRequest).not.toHaveBeenCalled();
  });

  test('accepts typed data sent as an object or after the account', async () => {
    for (const params of [
      [sessionAccount, typedData],
      [JSON.stringify(typedData), sessionAccount],
    ]) {
      vi.clearAllMocks();
      await onSessionRequest(buildEvent('eth_signTypedData_v4', params));

      expect(mockRespondSessionRequest).not.toHaveBeenCalled();
      expect(mockHandleWalletConnectRequest).toHaveBeenCalledTimes(1);
    }
  });

  test('rejects a request on a chain where the session did not approve the account', async () => {
    await onSessionRequest(buildEvent('personal_sign', ['0x68656c6c6f', sessionAccount.toLowerCase()], 'eip155:10'));

    expectRejectedAsInvalidParams();
    expect(mockHandleWalletConnectRequest).not.toHaveBeenCalled();
  });

  test('opens the signing request with the checksummed session account', async () => {
    await onSessionRequest(buildEvent('personal_sign', ['0x68656c6c6f', sessionAccount.toLowerCase()]));

    expect(mockRespondSessionRequest).not.toHaveBeenCalled();
    expect(mockShowErrorSheet).not.toHaveBeenCalled();
    expect(mockGetWalletWithAccount).toHaveBeenCalledWith(sessionAccount);
    expect(mockHandleWalletConnectRequest).toHaveBeenCalledTimes(1);
    expect(mockHandleWalletConnectRequest).toHaveBeenCalledWith(expect.objectContaining({ address: sessionAccount, chainId: 1 }));
  });

  test.each([
    ['calldata given as a byte array', { from: sessionAccount, to: recipient, data: [0xa9, 0x05, 0x9c, 0xbb] }],
    ['a sender other than the session account', { from: otherOwnedAccount, to: recipient, data: '0x' }],
  ])('rejects a transaction with %s', async (_, transaction) => {
    await onSessionRequest(buildEvent('eth_sendTransaction', [transaction]));

    expectRejectedAsInvalidParams();
    expect(mockHandleWalletConnectRequest).not.toHaveBeenCalled();
  });

  test('still shows the error sheet when responding to the dapp fails', async () => {
    mockRespondSessionRequest.mockRejectedValue(new Error('relay unavailable'));

    await expect(onSessionRequest(buildEvent('eth_signTypedData_v4', [nonHexAccount, typedData]))).resolves.toBeUndefined();

    expect(mockRespondSessionRequest).toHaveBeenCalledTimes(1);
    expect(mockShowErrorSheet).toHaveBeenCalledTimes(1);
  });

  test('responds that the wallet is read-only for a watched session account', async () => {
    mockGetWalletWithAccount.mockReturnValue({ type: WalletTypes.readOnly });

    await onSessionRequest(buildEvent('personal_sign', ['0x68656c6c6f', sessionAccount.toLowerCase()]));

    expect(mockRespondSessionRequest).toHaveBeenCalledTimes(1);
    expect(mockRespondSessionRequest).toHaveBeenCalledWith({
      topic: 't',
      response: expect.objectContaining({ id: 1, error: expect.objectContaining({ message: 'Wallet is read-only' }) }),
    });
    expect(mockShowErrorSheet).toHaveBeenCalledTimes(1);
    expect(mockHandleWalletConnectRequest).not.toHaveBeenCalled();
  });
});

// ============ Local Helpers ================================================== //

function buildEvent(method: string, params: unknown, chainId = 'eip155:1') {
  return {
    id: 1,
    topic: 't',
    params: { chainId, request: { method, params } },
    verifyContext: {},
  } as unknown as SignClientTypes.EventArguments['session_request'];
}

function expectRejectedAsInvalidParams() {
  expect(mockRespondSessionRequest).toHaveBeenCalledTimes(1);
  expect(mockRespondSessionRequest).toHaveBeenCalledWith({
    topic: 't',
    response: { id: 1, jsonrpc: '2.0', error: { code: INVALID_PARAMS, message: 'Invalid params' } },
  });
  expect(mockShowErrorSheet).toHaveBeenCalledTimes(1);
}
