import React from 'react';

import { beforeEach, expect, it, vi } from 'vitest';

import { GasButton } from './GasButton';

type Element = React.ReactElement<{ children?: React.ReactNode; text?: string }>;
const state = vi.hoisted(() => ({ isSdkRoute: true, sdkSponsored: false, evmSponsored: false }));

vi.mock('react', async original => ({
  ...(await original<typeof import('react')>()),
  useCallback: (fn: unknown) => fn,
  useMemo: (fn: () => unknown) => fn(),
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, StyleSheet: { create: (styles: unknown) => styles } }));
vi.mock('react-native-reanimated', () => ({ default: { View: 'AnimatedView' }, runOnUI: vi.fn(), useAnimatedStyle: vi.fn() }));
vi.mock('../providers/swap-context', () => ({
  useSwapContext: () => ({ isSdkRoute: state.isSdkRoute, configProgress: { value: 0 }, SwapNavigation: { handleShowGas: vi.fn() } }),
}));
vi.mock('../hooks/useSdkSwapNetworkFee', () => ({ useSdkSwapNetworkFee: () => ({ sponsored: state.sdkSponsored }) }));
vi.mock('../hooks/useSwapNavigation', () => ({ NavigationSteps: {} }));
vi.mock('./EstimatedSwapGasFee', () => ({
  EstimatedSwapGasFee: 'EstimatedSwapGasFee',
  EstimatedSwapGasFeeSlot: 'EstimatedSwapGasFeeSlot',
}));
vi.mock('./UnmountOnAnimatedReaction', () => ({ UnmountOnAnimatedReaction: 'UnmountOnAnimatedReaction' }));
vi.mock('@/__swaps__/utils/swaps', () => ({ getColorValueForThemeWorklet: vi.fn() }));
vi.mock('@/components/animations/ButtonPressAnimation', () => ({ ButtonPressAnimation: 'ButtonPressAnimation' }));
vi.mock('@/components/buttons/GestureHandlerButton', () => ({ GestureHandlerButton: 'GestureHandlerButton' }));
vi.mock('@/components/native-context-menu/contextMenu', () => ({ default: 'ContextMenuButton' }));
vi.mock('@/design-system', () => ({ Box: 'Box', Inline: 'Inline', Text: 'Text', TextIcon: 'TextIcon' }));
vi.mock('@/features/gas/hooks/useCustomGas', () => ({ useCustomGasSettings: vi.fn() }));
vi.mock('@/features/gas/hooks/useSelectedGas', () => ({ setSelectedGasSpeed: vi.fn(), useSelectedGasSpeed: () => 'normal' }));
vi.mock('@/features/gas/utils/gas', () => ({
  default: { SWAP_GAS_ICONS: { normal: { icon: 'normal' }, custom: { icon: 'custom' } } },
}));
vi.mock('@/features/gas/utils/meteorology', () => ({ getCachedCurrentBaseFee: vi.fn(), useMeteorologySuggestions: () => ({}) }));
vi.mock('@/features/gas/utils/parseGas', () => ({ weiToGwei: vi.fn() }));
vi.mock('@/helpers/utilities', () => ({ add: vi.fn(), formatNumber: vi.fn() }));
vi.mock('@/languages', async () => ({ t: (key: string) => key, l: (await import('@/languages/en_US.json')).default.translation }));
vi.mock('@/state/swaps/sponsoredSwapStore', () => ({ useIsSponsoredSwap: () => state.evmSponsored }));
vi.mock('@/state/swaps/swapsStore', () => ({ swapsStore: (select: (s: unknown) => unknown) => select({ inputAsset: { chainId: 1 } }) }));
vi.mock('@/styles/constants', () => ({ THICK_BORDER_WIDTH: 1 }));

function elementsOf(node: React.ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elementsOf);
  if (!React.isValidElement(node)) return [];
  const element = node as Element;
  const children =
    typeof element.type === 'function'
      ? (element.type as (props: Element['props']) => React.ReactNode)(element.props)
      : element.props.children;
  return [element, ...elementsOf(children)];
}

function render() {
  const elements = elementsOf(<GasButton />);
  return {
    text: elements.filter(element => element.type === 'Text').map(element => element.props.children),
    hasSpeedMenu: elements.some(element => element.type === 'ContextMenuButton'),
    hasFee: elements.some(element => element.type === 'EstimatedSwapGasFee'),
    placeholder: elements.find(element => element.type === 'EstimatedSwapGasFeeSlot')?.props.text,
  };
}

beforeEach(() => {
  state.isSdkRoute = true;
  state.sdkSponsored = false;
  state.evmSponsored = false;
});

it('keeps the gas speed menu on EVM swaps', () => {
  state.isSdkRoute = false;
  expect(render()).toEqual({ text: ['Normal'], hasSpeedMenu: true, hasFee: true, placeholder: undefined });
  state.evmSponsored = true;
  expect(render()).toEqual({ text: ['Free'], hasSpeedMenu: true, hasFee: true, placeholder: undefined });
});

it('shows the fee without a gas speed when the user pays it on an SDK route', () => {
  expect(render()).toEqual({ text: ['Network Fee'], hasSpeedMenu: false, hasFee: true, placeholder: undefined });
});

it('shows a gasless SDK route as free, with a placeholder for the fee the SDK does not expose', () => {
  state.sdkSponsored = true;
  expect(render()).toEqual({ text: ['Free'], hasSpeedMenu: false, hasFee: false, placeholder: '--' });
});
