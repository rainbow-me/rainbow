import React, { act } from 'react';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { assertIsSolanaAddress } from '@/features/solana/core/address';
import { enableSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { SolanaAuthenticationCancelled } from '@/features/wallet/data/solanaKeychain';
import {
  publishSolanaAccount,
  useAccountMetadataStore,
  type EnabledSolanaAccount,
} from '@/features/wallet/data/stores/accountMetadataStore';
import { EthereumWalletType } from '@/helpers/walletTypes';
import { logger } from '@/logger';
import { useWalletsStore } from '@/state/wallets/walletsStore';

import { useSolanaEnablement } from './useSolanaEnablement';

vi.mock('@/state/wallets/walletsStore', () => {
  const useWalletsStore = createBaseStore(() => ({ accountAddress: '', selected: null, walletReady: true, wallets: {} }));
  return { useWalletsStore, useAccountAddress: () => useWalletsStore(state => state.accountAddress) };
});
vi.mock('@/features/solana/hooks/useIsSolanaEnabled', () => ({ useIsSolanaEnabled: createBaseStore(() => true) }));
vi.mock('@/features/solana/data/fetchSolanaBalances', () => ({ fetchSolanaBalances: vi.fn(async () => null) }));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({ userAssetsStoreManager: createBaseStore(() => ({ currency: 'USD' })) }));
vi.mock('@/state/assets/userAssets', () => ({ useUserAssetsStore: createBaseStore(() => ({ hiddenAssets: new Set() })) }));
vi.mock('@/features/local-auth/keychain', () => ({}));
vi.mock('@/features/wallet/data/walletKeychain', () => ({}));
vi.mock('@/features/wallet/data/solanaKeychain', () => ({ SolanaAuthenticationCancelled: class extends Error {} }));
// Eligibility stays real; key derivation and storage are covered by solanaWallet.test.ts.
vi.mock('@/features/wallet/data/enableSolanaAccount', async () => ({
  ...(await vi.importActual<typeof import('@/features/wallet/data/enableSolanaAccount')>('@/features/wallet/data/enableSolanaAccount')),
  enableSolanaAccount: vi.fn(),
}));
vi.mock('@/logger', () => ({ logger: { error: vi.fn() }, RainbowError: Error }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const ROOT_TAG = 101;

const ACCOUNT_0 = '0x0000000000000000000000000000000000000002';
const ACCOUNT_1 = '0x0000000000000000000000000000000000000003';
const SOLANA_ADDRESS = 'EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS';
const WATCHED = '0x0000000000000000000000000000000000000001';

async function enableAccount0(): Promise<EnabledSolanaAccount> {
  assertIsSolanaAddress(SOLANA_ADDRESS);
  const record = {
    walletId: 'seed',
    index: 0,
    sourceEvmAddress: ACCOUNT_0,
    namespace: 'solana',
    address: SOLANA_ADDRESS,
    version: 1,
  } as const;
  publishSolanaAccount(record);
  return record;
}

let current: ReturnType<typeof useSolanaEnablement>;

function Probe() {
  current = useSolanaEnablement();
  return null;
}

function select(type: EthereumWalletType, address: string, index = 0) {
  const wallet = { id: type === EthereumWalletType.mnemonic ? 'seed' : 'other', type, addresses: [{ address, index, visible: true }] };
  useWalletsStore.setState({
    accountAddress: address,
    selected: wallet,
    wallets: { [wallet.id]: wallet },
  } as unknown as ReturnType<typeof useWalletsStore.getState>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(enableSolanaAccount).mockReset().mockImplementation(enableAccount0);
  useAccountMetadataStore.setState({ accounts: {} });
  select(EthereumWalletType.mnemonic, ACCOUNT_0);
  act(() => {
    renderer.render(<Probe />, ROOT_TAG, undefined, undefined);
  });
});

afterEach(() => {
  act(() => renderer.unmountComponentAtNode(ROOT_TAG));
});

it('enables a recovery phrase account and ignores repeated taps', async () => {
  expect(current.status).toBe('ready');
  let unlock: () => void = () => undefined;
  vi.mocked(enableSolanaAccount).mockImplementation(async () => {
    await new Promise<void>(resolve => {
      unlock = resolve;
    });
    return enableAccount0();
  });

  let done: Promise<unknown> = Promise.resolve();
  act(() => {
    done = Promise.all([current.enable(), current.enable()]);
  });
  expect(current.status).toBe('inProgress');

  await act(async () => {
    unlock();
    await done;
  });
  expect(enableSolanaAccount).toHaveBeenCalledTimes(1);
  expect(logger.error).not.toHaveBeenCalled();
  expect(current).toMatchObject({ status: 'enabled', address: SOLANA_ADDRESS });
});

it('reports a failure without enabling the account, then succeeds on retry', async () => {
  vi.mocked(enableSolanaAccount).mockRejectedValueOnce(new Error('locked'));
  await act(() => current.enable());
  expect(current.status).toBe('failed');
  expect(logger.error).toHaveBeenCalledOnce();
  expect(useAccountMetadataStore.getState().accounts).toEqual({});

  await act(() => current.enable());
  expect(current.status).toBe('enabled');
});

it('returns to the first state without reporting when authentication is cancelled', async () => {
  vi.mocked(enableSolanaAccount).mockRejectedValueOnce(new SolanaAuthenticationCancelled());
  await act(() => current.enable());
  expect(current.status).toBe('ready');
  expect(logger.error).not.toHaveBeenCalled();
  expect(useAccountMetadataStore.getState().accounts).toEqual({});
});

it('follows the selected account', async () => {
  vi.mocked(enableSolanaAccount).mockRejectedValueOnce(new Error('locked'));
  await act(() => current.enable());
  expect(current.status).toBe('failed');

  act(() => select(EthereumWalletType.mnemonic, ACCOUNT_1, 1));
  expect(current.status).toBe('ready');

  act(() => select(EthereumWalletType.mnemonic, ACCOUNT_0));
  await act(() => current.enable());
  expect(current.status).toBe('enabled');

  act(() => select(EthereumWalletType.readOnly, WATCHED));
  expect(current.status).toBe('unsupported');
  act(() => select(EthereumWalletType.mnemonic, ACCOUNT_0));
  expect(current.status).toBe('enabled');
});

it.each([EthereumWalletType.readOnly, EthereumWalletType.privateKey, EthereumWalletType.bluetooth])(
  'does not support a %s wallet',
  type => {
    act(() => select(type, WATCHED));
    expect(current.status).toBe('unsupported');
  }
);
