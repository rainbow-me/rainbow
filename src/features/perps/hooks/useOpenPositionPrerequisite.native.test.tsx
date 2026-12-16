import React, { act } from 'react';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, expect, it, vi } from 'vitest';

import { useHyperliquidAccountStore } from '@/features/perps/stores/hyperliquidAccountStore';
import { useUserAssetSearch } from '@/state/assets/userAssetsSearch';

import { useOpenPositionPrerequisite } from './useOpenPositionPrerequisite';

vi.mock('@/features/perps/stores/hyperliquidAccountStore', () => ({
  useHyperliquidAccountStore: createBaseStore(() => ({ hasBalance: () => false })),
}));
vi.mock('@/state/assets/userAssetsSearch', () => ({ useUserAssetSearch: createBaseStore(() => ({ defaultAssetIds: [] })) }));
vi.mock('@/features/cash/navigation/useAddCashRoute', () => ({ useAddCashRoute: () => ({ navigateToAddCash: vi.fn() }) }));
vi.mock('@/navigation/Navigation', () => ({ default: { handleAction: vi.fn() } }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');

let prerequisite: ReturnType<typeof useOpenPositionPrerequisite>;

function Consumer() {
  prerequisite = useOpenPositionPrerequisite();
  return null;
}

afterEach(() => act(() => renderer.unmountComponentAtNode(111)));

it.each([
  { perps: true, onchain: false, expected: undefined },
  { perps: true, onchain: true, expected: undefined },
  { perps: false, onchain: true, expected: 'deposit' },
  { perps: false, onchain: false, expected: 'fund_wallet' },
])('perps balance: $perps, onchain assets: $onchain -> $expected', ({ perps, onchain, expected }) => {
  useHyperliquidAccountStore.setState({ hasBalance: () => perps });
  useUserAssetSearch.setState({ defaultAssetIds: onchain ? ['eth_1'] : [] });

  act(() => renderer.render(<Consumer />, 111, undefined, undefined));

  expect(prerequisite?.type).toBe(expected);
});
