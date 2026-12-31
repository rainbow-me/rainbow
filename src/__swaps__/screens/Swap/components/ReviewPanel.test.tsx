import React from 'react';

import { expect, it, vi } from 'vitest';

import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';

import { ReviewPanel } from './ReviewPanel';

const state = vi.hoisted(() => ({ trade: null as unknown }));

vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, StyleSheet: { create: (styles: unknown) => styles }, View: 'View' }));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'AnimatedView' },
  useAnimatedStyle: () => ({}),
  useDerivedValue: (fn: () => unknown) => ({
    get value() {
      return fn();
    },
  }),
}));
vi.mock('../constants', () => ({ REVIEW_SHEET_ROW_HEIGHT: 10 }));
vi.mock('../providers/swap-context', () => ({
  useSwapContext: () => ({
    sdk: { trade: state.trade },
    isSdkRoute: true,
    configProgress: { value: 4 },
    lastTypedInput: { value: 'inputAmount' },
    internalSelectedInputAsset: { value: null },
    internalSelectedOutputAsset: { value: null },
    quote: { value: null },
  }),
}));
vi.mock('@/design-system', () => ({
  ...Object.fromEntries(
    ['AnimatedText', 'Bleed', 'Box', 'Column', 'Columns', 'Inline', 'Separator', 'Stack', 'Text', 'TextIcon'].map(name => [name, name])
  ),
  useColorMode: () => ({ isDarkMode: false }),
  useForegroundColor: () => 'black',
}));
vi.mock('@/design-system/utils/opacity', () => ({ opacity: () => 'black' }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({ backendNetworksActions: { getChainsLabel: () => ({}) } }));
vi.mock('@/state/swaps/sponsoredSwapStore', () => ({ useIsSponsoredSwap: () => false }));
vi.mock('@/languages', async () => ({ t: (key: string) => key, l: (await import('@/languages/en_US.json')).default.translation }));
vi.mock('@/styles/constants', () => ({ THICK_BORDER_WIDTH: 1 }));
vi.mock('@/__swaps__/screens/Swap/components/AnimatedChainImage', () => ({ AnimatedChainImage: 'AnimatedChainImage' }));
vi.mock('@/__swaps__/screens/Swap/components/GasButton', () => ({ ReviewGasButton: 'ReviewGasButton' }));
vi.mock('@/__swaps__/screens/Swap/hooks/useSwapNavigation', () => ({ NavigationSteps: { SHOW_REVIEW: 4 } }));
vi.mock('@/components/animations/animationConfigs', () => ({ SPRING_CONFIGS: {} }));
vi.mock('@/components/animations/ButtonPressAnimation', () => ({ ButtonPressAnimation: 'ButtonPressAnimation' }));
vi.mock('@/components/buttons/GestureHandlerButton', () => ({ GestureHandlerButton: 'GestureHandlerButton' }));
vi.mock('@/features/delegation/utils/willDelegate', () => ({ useWillExecuteDelegation: vi.fn(), willExecuteDelegation: vi.fn() }));
vi.mock('@/features/gas/hooks/useEstimatedGasTime', () => ({ useEstimatedGasTime: vi.fn() }));
vi.mock('@/features/gas/hooks/useSelectedGas', () => ({ useSelectedGasSpeed: vi.fn() }));
vi.mock('@/helpers/utilities', () => ({ convertRawAmountToBalanceWorklet: () => ({ display: '' }) }));
vi.mock('@/navigation/Navigation', () => ({ useNavigation: vi.fn() }));
vi.mock('@/state/swaps/swapsStore', () => ({ swapsStore: {}, useSwapsStore: vi.fn() }));
vi.mock('@/state/wallets/walletsStore', () => ({ getAccountAddress: vi.fn(), useAccountAddress: vi.fn() }));
vi.mock('./EstimatedSwapGasFee', () => ({
  EstimatedSwapGasFee: 'EstimatedSwapGasFee',
  EstimatedSwapGasFeeSlot: 'EstimatedSwapGasFeeSlot',
}));
vi.mock('./SdkSwapGasFee', () => ({ SdkSwapGasFee: 'SdkSwapGasFee' }));
vi.mock('./UnmountOnAnimatedReaction', () => ({ UnmountOnAnimatedReaction: 'UnmountOnAnimatedReaction' }));

type Element = React.ReactElement<{ children?: React.ReactNode; testID?: string }>;

function textOf(node: React.ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(textOf);
  if (typeof node === 'string') return [node];
  return React.isValidElement(node) ? textOf((node as Element).props.children) : [];
}

/** The innermost row that contains the label. */
function findRow(node: React.ReactNode, testID: string): Element | undefined {
  if (Array.isArray(node)) return node.map(child => findRow(child, testID)).find(Boolean);
  if (!React.isValidElement(node)) return undefined;
  const element = node as Element;
  const nested = findRow(element.props.children, testID);
  if (nested) return nested;
  const hasLabel = (child: React.ReactNode): boolean =>
    Array.isArray(child)
      ? child.some(hasLabel)
      : React.isValidElement(child) && ((child as Element).props.testID === testID || hasLabel((child as Element).props.children));
  return element.type === 'Columns' && hasLabel(element.props.children) ? element : undefined;
}

it.each([
  [true, 'full'],
  [true, 'partial'],
  [true, 'none'],
  [false, 'none'],
])('never calls the Rainbow fee free on an SDK route: gasless=%s, sponsorship=%s', (gasless, sponsorship) => {
  state.trade = {
    inputAsset: TEST_SWAP_ASSETS.sol,
    outputAsset: TEST_SWAP_ASSETS.usdc,
    account: { address: 'solana', sourceEvmAddress: '0x1' },
    prepared: { review: { gasless, sponsorship, output: { minimumAmount: 1n } } },
  };
  const text = textOf(findRow(ReviewPanel(), 'review-panel-rainbow-fee-label'));
  expect(text).toContain('Unknown');
  expect(text).not.toContain('Free');
});
