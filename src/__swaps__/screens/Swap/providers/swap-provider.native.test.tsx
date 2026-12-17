import React, { act, type ReactNode } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, expect, it, vi } from 'vitest';

import { type NativeCurrencyKey } from '@/features/currency/types';
import { type SolanaSwapSelection } from '@/features/solana/data/swapSelection';
import { useSolanaSwapContext } from '@/features/solana/ui/SolanaSwapProvider';

import { useSwapContext } from './swap-context';
import { type SwapContextValue } from './swap-context-contract';
import { SwapProvider } from './swap-provider';
import { useSwapScreenComponents } from './swap-screen-context';

const state = vi.hoisted(() => ({
  currency: 'USD' as NativeCurrencyKey,
  starts: { evm: 0, sdk: 0 },
  stops: { evm: 0, sdk: 0 },
  calls: vi.fn(),
  evm: undefined as SwapContextValue | undefined,
  sdk: {} as Record<string, SwapContextValue>,
}));
vi.mock('./evm-swap-provider', async () => {
  const { useEffect } = await import('react');
  const { SwapContextProvider } = await import('./swap-context');
  return {
    EvmSwapProvider: ({ children }: { children: ReactNode }) => {
      useEffect(() => {
        state.starts.evm += 1;
        return () => {
          state.stops.evm += 1;
        };
      }, []);
      return <SwapContextProvider value={state.evm}>{children}</SwapContextProvider>;
    },
  };
});
vi.mock('@/features/solana/ui/useSolanaSwapController', async () => {
  const { useEffect } = await import('react');
  return {
    useSolanaSwapController: (selection: SolanaSwapSelection, currency: NativeCurrencyKey) => {
      state.calls(selection.accountKey, currency);
      useEffect(() => {
        state.starts.sdk += 1;
        return () => {
          state.stops.sdk += 1;
        };
      }, []);
      return state.sdk[selection.accountKey];
    },
  };
});
vi.mock('@/state/assets/userAssetsStoreManager', () => ({
  userAssetsStoreManager: (select: (value: { currency: NativeCurrencyKey }) => unknown) => select({ currency: state.currency }),
}));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
let screenComponents: ReturnType<typeof useSwapScreenComponents>;
let latest: SwapContextValue | undefined;
let sdkLatest: ReturnType<typeof useSolanaSwapContext> | undefined;
function Probe() {
  latest = useSwapContext();
  screenComponents = useSwapScreenComponents();
  return null;
}
function SdkProbe() {
  sdkLatest = useSolanaSwapContext();
  return <Probe />;
}
function render(selection?: SolanaSwapSelection) {
  act(() =>
    renderer.render(<SwapProvider selection={selection}>{selection ? <SdkProbe /> : <Probe />}</SwapProvider>, 131, undefined, undefined)
  );
}
afterEach(() => act(() => renderer.unmountComponentAtNode(131)));

it('mounts only the active controller, shares its exact values, and disposes SDK state on account/engine changes', () => {
  const context = (id: string | null) =>
    ({
      internalSelectedOutputAsset: { value: id ? { uniqueId: id } : null },
      SwapNavigation: { handleInputPress: vi.fn() },
    }) as unknown as SwapContextValue;
  state.evm = context('evm');
  state.sdk = { accountA: context('solanaA'), accountB: context(null) };
  const selection = { accountKey: 'accountA' } as SolanaSwapSelection;

  render();
  expect(latest).toBe(state.evm);
  expect(screenComponents.BottomPanel).toBe('EvmPanel');
  expect(screenComponents.Observers).toBe('EvmObservers');
  expect(state.starts).toEqual({ evm: 1, sdk: 0 });
  expect(state.calls).not.toHaveBeenCalled();

  render(selection);
  expect(state.stops).toEqual({ evm: 1, sdk: 0 });
  expect(state.starts).toEqual({ evm: 1, sdk: 1 });
  expect(latest).toBe(state.sdk.accountA);
  expect(sdkLatest).toBe(latest);
  expect(screenComponents.BottomPanel).toBe('SdkPanel');
  expect(screenComponents.NavbarAccessory).toBeUndefined();
  expect(screenComponents.Observers).toBeUndefined();
  expect(latest?.internalSelectedOutputAsset).toBe(state.sdk.accountA.internalSelectedOutputAsset);
  latest?.SwapNavigation.handleInputPress();
  expect(state.sdk.accountA.SwapNavigation.handleInputPress).toHaveBeenCalledOnce();

  state.currency = 'EUR';
  state.sdk.accountA = context('updatedA');
  render(selection);
  expect(latest).toBe(state.sdk.accountA);
  expect(state.calls).toHaveBeenLastCalledWith('accountA', 'EUR');
  expect(state.starts.sdk).toBe(1);

  render({ ...selection, accountKey: 'accountB' });
  expect(state.stops.sdk).toBe(1);
  expect(state.starts.sdk).toBe(2);
  expect(latest).toBe(state.sdk.accountB);
  expect(latest?.internalSelectedOutputAsset.value).toBeNull();

  render();
  expect(state.stops.sdk).toBe(2);
  expect(state.starts.evm).toBe(2);
  expect(latest).toBe(state.evm);
  expect(screenComponents.BottomPanel).toBe('EvmPanel');
  expect(screenComponents.Observers).toBe('EvmObservers');
});

vi.mock('../components/EvmSwapScreenDetails', () => ({
  EvmSwapObservers: 'EvmObservers',
  EvmSwapQuoteDetails: 'EvmQuoteDetails',
  SwapSettings: 'EvmSettings',
}));
vi.mock('../components/SwapBottomPanel', () => ({ SwapBottomPanel: 'EvmPanel' }));
vi.mock('@/features/solana/ui/SolanaSwapPanels', () => ({ SolanaSwapBottomPanel: 'SdkPanel', SolanaSwapQuoteDetails: 'SdkQuoteDetails' }));
