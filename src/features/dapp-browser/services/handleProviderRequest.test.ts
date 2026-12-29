import { type RefObject } from 'react';
import { Alert } from 'react-native';

import type WebView from 'react-native-webview';
import { getAddress, toHex } from 'viem';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi, type Mock } from 'vitest';

import networkFixture from '@/features/network/__fixtures__/networks.json';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId, type BackendNetwork } from '@/features/network/types/backendNetworks';
import { time } from '@/framework/core/utils/time';
import walletTypes from '@/helpers/walletTypes';
import { logger } from '@/logger';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useNavigationStore } from '@/state/navigation/navigationStore';

import { useAppSessionsStore } from '../stores/appSessionsStore';
import { appMessenger } from './AppMessenger';
import { handleProviderRequestApp } from './handleProviderRequest';

vi.mock('react-native', () => ({
  Alert: { alert: vi.fn() },
  AppState: { addEventListener: vi.fn() },
  Platform: { OS: 'ios', select: ({ ios }: { ios: unknown }) => ios },
}));
vi.mock('@coinbase/mobile-wallet-protocol-host', () => ({}));
vi.mock('@/components/toasts/WalletConnectToast', () => ({ hideWalletConnectToast: vi.fn() }));
vi.mock('@/config/debug', () => ({ enableActionsOnReadOnlyWallet: false }));
vi.mock('@/features/dapp/resources/dapp', () => ({ getCachedDappMetadata: vi.fn(), getDappMetadata: vi.fn() }));
vi.mock('@/features/network/constants/networks.json', () => import('@/features/network/__fixtures__/networks.json'));
vi.mock('@/features/wallet-connect/handlers/handleSessionRequestResponse', () => ({ handleSessionRequestResponse: vi.fn() }));
vi.mock('@/features/wallet-connect/stores/walletConnectRequestsStore', () => ({ removeWalletConnectRequest: vi.fn() }));
vi.mock('@/features/wallet/utils/watchingAlert', () => ({ watchingAlert: vi.fn() }));
vi.mock('@/handlers/imgix', () => ({ maybeSignUri: vi.fn() }));
vi.mock('@/handlers/web3', () => ({ getProvider: vi.fn() }));
vi.mock('@/logger', () => ({
  RainbowError: class RainbowError extends Error {},
  logger: { debug: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));
vi.mock('@/navigation/Navigation', () => ({
  default: { handleAction: vi.fn(), replace: vi.fn() },
  getActiveRoute: vi.fn(),
}));
vi.mock('@/state/wallets/walletsStore', () => ({
  getAccountAddress: vi.fn(),
  getIsReadOnlyWallet: vi.fn(),
  getWalletWithAccount: () => ({ type: walletTypes.mnemonic }),
}));

const ACCOUNT = getAddress('0xd8da6bf26964af9d7eed9e03e53415d37aa96045');
const HOST = 'dapp.example';
const URL = `https://${HOST}`;
const UNSUPPORTED_CHAIN_ID = 999_999;
const MESSAGE = '0x68656c6c6f';

const ethereum = networkFixture.networks[0] as BackendNetwork;
const mockHandleAction = Navigation.handleAction as Mock;

beforeAll(() => {
  vi.useFakeTimers();
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.clearAllMocks();
  // Moves past the alert and warning debounces, so each test starts fresh.
  vi.advanceTimersByTime(time.seconds(1));
  useAppSessionsStore.setState({ appSessions: {} });
  useNavigationStore.setState({ activeRoute: Routes.DAPP_BROWSER_SCREEN });
  useBackendNetworksStore.setState({
    backendNetworks: [ethereum, { ...ethereum, id: String(ChainId.base) }, { ...ethereum, id: String(ChainId.sepolia), testnet: true }],
  });
});

describe('signing requests', () => {
  test.each([
    ['personal_sign', [MESSAGE, ACCOUNT]],
    ['eth_sendTransaction', [{ from: ACCOUNT, to: ACCOUNT, value: '0x0' }]],
    ['eth_signTypedData_v4', [ACCOUNT, typedData(UNSUPPORTED_CHAIN_ID)]],
  ])('rejects %s from a session saved on an unsupported chain before the signing sheet opens', async (method, params) => {
    saveSession(UNSUPPORTED_CHAIN_ID);

    const { error, result } = await request(method, params);

    expect(mockHandleAction).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
    expect(error?.message).toBe('Chain Id not supported');
    expect(Alert.alert).toHaveBeenCalledOnce();
    // Only the chain and the request type: never the message, transaction or address.
    expect((logger.warn as Mock).mock.calls).toEqual([[expect.any(String), { chainId: UNSUPPORTED_CHAIN_ID, method }]]);
  });

  test('lets a session saved on an unsupported chain switch to a supported one and sign', async () => {
    saveSession(UNSUPPORTED_CHAIN_ID);

    expect(await request('wallet_switchEthereumChain', [{ chainId: toHex(ChainId.base) }])).toMatchObject({ result: null });
    expect(savedChainId()).toBe(ChainId.base);

    await expectSigningSheet(ChainId.base);
  });

  test.each([
    ['a mainnet', ChainId.base],
    ['a testnet', ChainId.sepolia],
  ])('opens the signing sheet on %s', async (_, chainId) => {
    saveSession(chainId);
    await expectSigningSheet(chainId);
  });
});

describe('connecting', () => {
  test('ignores an unsupported chain suggested by the dapp', async () => {
    const response = request('eth_requestAccounts', [{ chainId: toHex(UNSUPPORTED_CHAIN_ID) }]);

    await approveConnection();

    expect(await response).toMatchObject({ result: [ACCOUNT.toLowerCase()] });
    expect(savedChainId()).toBe(ChainId.mainnet);
    expect((logger.warn as Mock).mock.calls).toEqual([
      [expect.any(String), { chainId: UNSUPPORTED_CHAIN_ID, method: 'eth_requestAccounts' }],
    ]);
  });

  test.each([ChainId.base, ChainId.sepolia])('keeps the supported chain %i suggested by the dapp', async chainId => {
    const response = request('eth_requestAccounts', [{ chainId: toHex(chainId) }]);

    await approveConnection();
    await response;

    expect(savedChainId()).toBe(chainId);
  });

  test('rejects a switch to an unsupported chain when not connected, instead of reporting success on another chain', async () => {
    const { error } = await request('wallet_switchEthereumChain', [{ chainId: toHex(UNSUPPORTED_CHAIN_ID) }]);

    expect(error?.message).toBe('Chain Id not supported');
    expect(mockHandleAction).not.toHaveBeenCalled();
    expect(savedChainId()).toBeUndefined();
    expect(Alert.alert).toHaveBeenCalledOnce();
  });

  test('connects on the supported chain a dapp switches to when not connected', async () => {
    const response = request('wallet_switchEthereumChain', [{ chainId: toHex(ChainId.base) }]);

    await approveConnection();

    expect(await response).toMatchObject({ result: null });
    expect(savedChainId()).toBe(ChainId.base);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});

describe('repeated requests on an unsupported chain', () => {
  const method = 'wallet_switchEthereumChain';
  const params = [{ chainId: toHex(UNSUPPORTED_CHAIN_ID) }];

  test('answers every rejected request but logs once, even when the browser is not focused', async () => {
    useNavigationStore.setState({ activeRoute: Routes.WALLET_SCREEN });

    const responses = await Promise.all(Array.from({ length: 20 }, () => request(method, params)));

    expect(responses.map(({ error }) => error?.message)).toEqual(Array(20).fill('Chain Id not supported'));
    expect((logger.warn as Mock).mock.calls).toEqual([[expect.any(String), { chainId: UNSUPPORTED_CHAIN_ID, method }]]);
    expect(Alert.alert).not.toHaveBeenCalled();

    vi.advanceTimersByTime(time.seconds(1));
    await request(method, params);
    expect(logger.warn).toHaveBeenCalledTimes(2);
  });

  test('logs an ignored suggestion once, without hiding a rejection that follows', async () => {
    void request('eth_requestAccounts', params);
    void request('eth_requestAccounts', params);
    await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledTimes(2));
    const { error } = await request(method, params);

    expect(error?.message).toBe('Chain Id not supported');
    expect((logger.warn as Mock).mock.calls.map(([, details]) => details)).toEqual([
      { chainId: UNSUPPORTED_CHAIN_ID, method: 'eth_requestAccounts' },
      { chainId: UNSUPPORTED_CHAIN_ID, method },
    ]);
  });
});

// ============ Helpers ======================================================== //

let requestId = 0;

type DappResponse = { result?: unknown; error?: { message: string } };

/** Sends a dapp request through the messenger, provider and session store, and returns what the page receives. */
function request(method: string, params: unknown[]): Promise<DappResponse> {
  const id = ++requestId;
  return new Promise(resolve => {
    const injectJavaScript = (script: string) => {
      const reply = JSON.parse(script.slice('window.postMessage('.length, -1));
      if (reply.id === id) resolve(reply.payload.response);
    };
    const webViewRef = { current: { injectJavaScript } } as unknown as RefObject<WebView | null>;
    const messenger = appMessenger(webViewRef, 'tab', URL);

    handleProviderRequestApp({
      messenger,
      data: { topic: '> providerRequest', id, payload: { id, method, params } },
      meta: { sender: { url: URL } },
    });
  });
}

function saveSession(chainId: number) {
  useAppSessionsStore.getState().addSession({ host: HOST, address: ACCOUNT, chainId, url: URL });
}

function savedChainId() {
  return useAppSessionsStore.getState().getActiveSession({ host: HOST })?.sessions[ACCOUNT];
}

/** Approves the connection sheet the way the sheet does: on the proposed chain, else the first available one. */
async function approveConnection() {
  await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());
  const [route, { meta, callback }] = mockHandleAction.mock.calls[0];
  expect(route).toBe(Routes.WALLET_CONNECT_APPROVAL_SHEET);
  await callback(true, meta.proposedChainId || meta.chainIds[0], ACCOUNT);
}

async function expectSigningSheet(chainId: ChainId) {
  const response = request('personal_sign', [MESSAGE, ACCOUNT]);
  await vi.waitFor(() => expect(mockHandleAction).toHaveBeenCalledOnce());

  const [route, params] = mockHandleAction.mock.calls[0];
  expect(route).toBe(Routes.CONFIRM_REQUEST);
  expect(params.chainId).toBe(chainId);

  params.onSuccess('0xsignature');
  expect(await response).toMatchObject({ result: '0xsignature' });
}

function typedData(chainId: number) {
  return JSON.stringify({
    domain: { name: 'Example', chainId },
    message: { contents: 'hello' },
    primaryType: 'Mail',
    types: { EIP712Domain: [{ name: 'name', type: 'string' }], Mail: [{ name: 'contents', type: 'string' }] },
  });
}
