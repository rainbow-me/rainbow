import React, { act } from 'react';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { getUniqueId } from '@/entities/assetId';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';

import { SyncSwapStateAndSharedValues, useSyncedSwapQuoteStore } from './SyncSwapStateAndSharedValues';

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  getLegacyUserAsset: vi.fn(() => null),
  hasEnoughFundsForGas: { value: undefined as boolean | undefined },
}));
const assets = createBaseStore(() => ({ getLegacyUserAsset: mocks.getLegacyUserAsset, getStatus: () => false }));
vi.mock('@/state/assets/userAssets', () => ({ useUserAssetsStore: (selector: Parameters<typeof assets>[0]) => assets(selector) }));
vi.mock('@/state/swaps/swapsStore', () => ({ useSwapsStore: { getState: () => ({ preferredNetwork: ChainId.base }) } }));
vi.mock('../navigateToSwaps', () => ({ getSwapsNavigationParams: () => ({ inputAsset: undefined }) }));
vi.mock('./evm-swap-provider', () => ({
  useEvmSwapContext: () => ({
    SwapInputController: { updateMaxSwappableAmount: vi.fn() },
    hasEnoughFundsForGas: mocks.hasEnoughFundsForGas,
    internalSelectedInputAsset: { value: undefined },
    quote: { value: null },
  }),
}));
vi.mock('./SyncSwapRewardsEstimate', () => ({ SyncSwapRewardsEstimate: () => null }));
vi.mock('@/features/gas/hooks/useSelectedGas', () => ({ useSelectedGas: () => undefined }));
vi.mock('../hooks/useSwapEstimatedGasLimit', () => ({ useSwapEstimatedGasLimit: () => undefined }));
vi.mock('@/state/swaps/sponsoredSwapStore', () => ({ useIsSponsoredSwap: () => false }));
vi.mock('@/state/internal/hooks/useStoreSharedValue', () => ({ useStoreSharedValue: () => ({ value: false }) }));
vi.mock('@/analytics', () => ({ analytics: { track: vi.fn() } }));
vi.mock('@/env', () => ({ IS_TEST: false, RPC_PROXY_API_KEY: 'test', IS_DEV: false, IS_PROD: false }));
vi.mock('@/features/network/api/fetchBackendNetworks', () => ({ fetchBackendNetworks: mocks.fetch }));
vi.mock('@/features/solana/constants/networkAssets', () => ({ SOLANA_NETWORK_COLOR: { light: '#000100', dark: '#373737' } }));
vi.mock('@/state/connectedToAnvil', () => ({ useConnectedToAnvilStore: { getState: () => ({ connectedToAnvil: false }) } }));
vi.mock('react-native-reanimated', async () => {
  const { convertToRGBA, isColor } = await vi.importActual<Pick<typeof import('react-native-reanimated'), 'convertToRGBA' | 'isColor'>>(
    'react-native-reanimated/lib/module/Colors'
  );
  const { useRef } = await vi.importActual<typeof import('react')>('react');
  return {
    convertToRGBA,
    isColor,
    useAnimatedReaction: vi.fn(),
    useSharedValue: <T,>(value: T) => useRef({ value }).current,
    runOnJS: (fn: unknown) => fn,
    runOnUI: (fn: unknown) => fn,
  };
});

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const networks = useBackendNetworksStore.getState().backendNetworks;
const withoutBase = networks.filter(network => network.id !== String(ChainId.base));
const baseNativeId = getUniqueId(useBackendNetworksStore.getState().getChainsNativeAsset()[ChainId.base].address, ChainId.base);
function render() {
  act(() => renderer.render(<SyncSwapStateAndSharedValues />, 132, undefined, undefined));
}
async function refresh(next: typeof networks) {
  mocks.fetch.mockResolvedValue({ networks: next });
  await act(async () => {
    await useBackendNetworksStore.getState().fetch(undefined, { staleTime: 0 });
  });
}

beforeEach(() => {
  mocks.fetch.mockReset();
  mocks.getLegacyUserAsset.mockClear();
  mocks.hasEnoughFundsForGas.value = undefined;
  useBackendNetworksStore.setState({ backendNetworks: networks });
  useSyncedSwapQuoteStore.setState({ assetToSell: undefined, chainId: undefined, quote: null });
});
afterEach(() => {
  act(() => renderer.unmountComponentAtNode(132));
  useBackendNetworksStore.setState({ backendNetworks: networks });
});

it('opens with a removed preferred network and no input asset without claiming enough gas', async () => {
  await refresh(withoutBase);
  render();
  expect(mocks.getLegacyUserAsset).not.toHaveBeenCalled();
  expect(mocks.hasEnoughFundsForGas.value).toBe(false);
});

it('tracks network removal and restoration while mounted without constructing a missing-address ID', async () => {
  render();
  expect(mocks.getLegacyUserAsset).toHaveBeenLastCalledWith(baseNativeId);
  mocks.getLegacyUserAsset.mockClear();

  await refresh(withoutBase);
  expect(mocks.getLegacyUserAsset).not.toHaveBeenCalled();
  expect(mocks.hasEnoughFundsForGas.value).toBe(false);

  await refresh(networks);
  expect(mocks.getLegacyUserAsset).toHaveBeenLastCalledWith(baseNativeId);
});
