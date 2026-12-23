import React, { act, useEffect, type PropsWithChildren } from 'react';
import { BackHandler } from 'react-native';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useSolanaEnablement } from '@/features/solana/hooks/useSolanaEnablement';

import { EnableSolanaSheet } from './EnableSolanaSheet';

const { panelSheet, setOptions } = vi.hoisted(() => ({ panelSheet: vi.fn(), setOptions: vi.fn() }));

vi.mock('@/features/solana/hooks/useSolanaEnablement', () => ({ useSolanaEnablement: vi.fn() }));
vi.mock('@/navigation/Navigation', () => ({ useNavigation: () => ({ goBack: vi.fn(), replace: vi.fn(), setOptions }) }));
vi.mock('@react-navigation/native', () => ({ useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) }));
vi.mock('@/components/PanelSheet/PanelSheet', () => ({
  PanelSheet: (props: PropsWithChildren<{ showTapToDismiss: boolean }>) => {
    panelSheet(props.showTapToDismiss);
    return props.children;
  },
}));
vi.mock('@/design-system', () => ({ Box: ({ children }: PropsWithChildren) => children, Text: () => null }));
vi.mock('@/features/cash/components/CashActionButton', () => ({ CashActionButton: () => null }));
vi.mock('@/features/network/components/ChainImage', () => ({ ChainImage: () => null }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const ROOT_TAG = 102;
const ADDRESS = 'EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS';

type Status = ReturnType<typeof useSolanaEnablement>['status'];

const useStatusStore = createBaseStore<{ status: Status }>(() => ({ status: 'ready' }));
const backHandlers = new Set<() => boolean | null | undefined>();

const show = (status: Status) => act(() => useStatusStore.setState({ status }));

function expectClosable(closable: boolean) {
  expect(setOptions).toHaveBeenLastCalledWith({ allowsDragToDismiss: closable, enablePanDownToClose: closable });
  expect(panelSheet).toHaveBeenLastCalledWith(closable);
  expect([...backHandlers].some(handler => handler())).toBe(!closable);
}

beforeEach(() => {
  vi.clearAllMocks();
  backHandlers.clear();
  useStatusStore.setState({ status: 'ready' });
  vi.mocked(useSolanaEnablement).mockImplementation(
    () => ({ address: ADDRESS, enable: vi.fn(), status: useStatusStore(s => s.status) }) as never
  );
  vi.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
    backHandlers.add(handler);
    return { remove: () => backHandlers.delete(handler) };
  });
  act(() => {
    renderer.render(<EnableSolanaSheet />, ROOT_TAG, undefined, undefined);
  });
});

afterEach(() => {
  act(() => renderer.unmountComponentAtNode(ROOT_TAG));
});

it.each<Status>(['enabled', 'failed', 'ready'])('cannot be closed during setup, then can be once the status is %s', result => {
  expectClosable(true);

  show('inProgress');
  expectClosable(false);

  show(result);
  expectClosable(true);
});
