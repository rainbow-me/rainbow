import React, { act, type ReactElement } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useOnceAccountLoaded } from './useOnceAccountLoaded';

type Account = { balance: string };

const { fetchAccount, focus, useAccountStore, useWalletStore } = await vi.hoisted(async () => {
  const { createBaseStore, createQueryStore } = await import('@storesjs/stores');
  const fetchAccount = vi.fn<() => Promise<Account>>();
  const useWalletStore = createBaseStore(() => ({ address: 0 }));
  const useAccountStore = createQueryStore<Account, { address: number }>({
    fetcher: fetchAccount,
    params: { address: $ => $(useWalletStore).address },
    retry: false,
  });
  return { fetchAccount, focus: { current: true }, useAccountStore, useWalletStore };
});

vi.mock('@react-navigation/native', () => ({ useIsFocused: () => focus.current }));
vi.mock('@/features/perps/stores/hyperliquidAccountStore', () => ({ useHyperliquidAccountStore: useAccountStore }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');

const opened = vi.fn<(balance: string | undefined) => void>();
let press: () => void;

function Button() {
  const balance = useAccountStore(state => state.getData()?.balance);
  press = useOnceAccountLoaded(() => opened(balance));
  return null;
}

function render(element: ReactElement): void {
  act(() => renderer.render(element, 111, undefined, undefined));
}

let account: PromiseWithResolvers<Account>;

beforeEach(() => {
  focus.current = true;
  opened.mockClear();
  account = Promise.withResolvers<Account>();
  fetchAccount.mockReturnValue(account.promise);
  // A wallet whose account hasn't loaded yet
  useWalletStore.setState(({ address }) => ({ address: address + 1 }));
  render(<Button />);
});
afterEach(() => act(() => renderer.unmountComponentAtNode(111)));

it('runs once with the loaded account when pressed before it loads', async () => {
  act(() => press());
  act(() => press());
  expect(opened).not.toHaveBeenCalled();

  await act(async () => account.resolve({ balance: '100' }));
  render(<Button />);
  expect(opened.mock.calls).toEqual([['100']]);

  act(() => press());
  expect(opened).toHaveBeenCalledTimes(2);
});

it('runs without an account when loading fails', async () => {
  act(() => press());
  await act(async () => account.reject(new Error('offline')));
  expect(opened.mock.calls).toEqual([[undefined]]);
});

it('waits for a retry that is in flight after a failed load', async () => {
  await act(async () => account.reject(new Error('offline')));
  account = Promise.withResolvers<Account>();
  fetchAccount.mockReturnValue(account.promise);
  act(() => void useAccountStore.getState().fetch(undefined, { force: true }));

  act(() => press());
  expect(opened).not.toHaveBeenCalled();

  await act(async () => account.resolve({ balance: '100' }));
  expect(opened.mock.calls).toEqual([['100']]);
});

it('drops the press when the user leaves the screen before the account loads', async () => {
  act(() => press());
  focus.current = false;
  render(<Button />);
  focus.current = true;
  render(<Button />);
  await act(async () => account.resolve({ balance: '100' }));
  expect(opened).not.toHaveBeenCalled();
});
