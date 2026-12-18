import { beforeEach, expect, it, vi } from 'vitest';

import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { type SupportedChainId } from '../types/supportedChainId';
import { NetworkSelector } from './NetworkSelector';

const mocks = vi.hoisted(() => ({
  allowedNetworks: undefined as SupportedChainId[] | undefined,
  pinnedNetworks: [1] as SupportedChainId[],
  searching: false,
  setSelected: vi.fn(),
}));
vi.mock('react', async original => ({
  ...(await original<typeof import('react')>()),
  memo: (component: unknown) => component,
  useCallback: (fn: unknown) => fn,
  useMemo: (fn: () => unknown) => fn(),
  useRef: () => ({ current: null }),
  useState: () => [mocks.searching, vi.fn()],
  useEffect: () => undefined,
}));
vi.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  StyleSheet: { create: (styles: unknown) => styles, absoluteFillObject: {} },
  ScrollView: 'ScrollView',
  View: 'View',
  Pressable: 'Pressable',
}));
vi.mock('@react-native-masked-view/masked-view', () => ({ default: 'MaskedView' }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
vi.mock('react-native-blur-view', () => ({ BlurView: 'BlurView' }));
vi.mock('react-native-keyboard-controller', () => ({ KeyboardAwareScrollView: 'ScrollView', KeyboardStickyView: 'StickyView' }));
vi.mock('react-native-svg', () => ({ default: 'Svg', Path: 'Path' }));
vi.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { selected: undefined, allowedNetworks: mocks.allowedNetworks, setSelected: mocks.setSelected } }),
}));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'AnimatedView' },
  useSharedValue: (value: unknown) => ({ value }),
  useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
  useAnimatedStyle: (fn: () => unknown) => fn(),
  withSpring: (value: unknown) => value,
  runOnJS: (fn: unknown) => fn,
}));
vi.mock('react-native-gesture-handler', () => {
  const gesture = {
    activateAfterLongPress: vi.fn().mockReturnThis(),
    maxPointers: vi.fn().mockReturnThis(),
    onTouchesDown: vi.fn().mockReturnThis(),
    onChange: vi.fn().mockReturnThis(),
    onFinalize: vi.fn().mockReturnThis(),
    enabled: vi.fn().mockReturnThis(),
    onEnd: vi.fn().mockReturnThis(),
  };
  return { Gesture: { Pan: () => gesture, Tap: () => gesture, Exclusive: () => gesture }, GestureDetector: 'GestureDetector' };
});
vi.mock('react-native-turbo-haptics', () => ({ triggerHaptics: vi.fn() }));
vi.mock('@/navigation/Navigation', () => ({ default: { goBack: vi.fn() }, useNavigation: vi.fn() }));
vi.mock('@/components/AnimatedComponents/AnimatedTextIcon', () => ({ AnimatedTextIcon: 'TextIcon' }));
vi.mock('@/components/animations/animationConfigs', () => ({ SPRING_CONFIGS: { springConfig: {} }, TIMING_CONFIGS: {} }));
vi.mock('@/components/animations/ButtonPressAnimation', () => ({ ButtonPressAnimation: 'Button' }));
vi.mock('@/components/buttons/GestureHandlerButton', () => ({ GestureHandlerButton: 'GestureButton' }));
vi.mock('@/components/easing-gradient/EasingGradient', () => ({ EasingGradient: 'Gradient' }));
vi.mock('@/components/TapToDismiss', () => ({ TapToDismiss: 'TapToDismiss' }));
vi.mock('@/design-system', () => ({ Box: 'Box', globalColors: {} }));
vi.mock('@/design-system/color/useForegroundColor', () => ({ useForegroundColor: () => '#000000' }));
vi.mock('@/languages', () => ({ t: () => '', l: { network_selector: {}, button: {} } }));
vi.mock('@/utils/deviceUtils', () => ({ DEVICE_WIDTH: 390, deviceUtils: { dimensions: { height: 844 } } }));
vi.mock('@/utils/safeAreaInsetValues', () => ({ default: { top: 0, bottom: 0 } }));
vi.mock('../components/ChainImage', () => ({ ChainImage: 'ChainImage' }));
vi.mock('../components/SearchBar', () => ({ SearchBar: 'SearchBar', SEARCH_BAR_HEIGHT: 40 }));
vi.mock('../stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      getSupportedChains: () => [
        { id: 1, name: 'Ethereum' },
        { id: SOLANA_CHAIN_ID, name: 'Solana' },
      ],
      getSortedSupportedChainIds: () => [1, SOLANA_CHAIN_ID],
    }),
  },
}));
vi.mock('../stores/networkSwitcherStore', () => ({
  networkSwitcherStore: Object.assign(() => 'sol', { getState: () => ({ pinnedNetworks: mocks.pinnedNetworks }), setState: vi.fn() }),
  defaultPinnedNetworks: [1],
  customizeNetworksBannerStore: { getState: () => ({ dismissedAt: 0 }) },
  dismissCustomizeNetworksBanner: vi.fn(),
  shouldShowCustomizeNetworksBanner: vi.fn(),
}));

beforeEach(() => {
  mocks.allowedNetworks = undefined;
  mocks.pinnedNetworks = [1];
  mocks.searching = false;
  mocks.setSelected.mockClear();
});

it.each([undefined, [1], [SOLANA_CHAIN_ID], []].map(allowedNetworks => ({ allowedNetworks })))(
  'honors caller network eligibility in the grid: $allowedNetworks',
  ({ allowedNetworks }) => {
    mocks.allowedNetworks = allowedNetworks;
    const tree = NetworkSelector();
    const grid = tree.props.children[1].props.children[2];
    const expected = allowedNetworks ?? [1, SOLANA_CHAIN_ID];
    expect(grid.props.chains.map((chain: { id: number }) => chain.id)).toEqual(expected);
    const rendered = grid.type(grid.props);
    const rows = rendered.props.children.props.children.props.children;
    const displayed = [...rows[0], ...rows[3]].map((row: { props: { chainId: number } }) => row.props.chainId);
    expect(displayed).toEqual(expected);
  }
);

it('retains a pinned Solana network and passes its ID to the caller on selection', () => {
  mocks.pinnedNetworks = [SOLANA_CHAIN_ID, 1];
  const grid = NetworkSelector().props.children[1].props.children[2];
  const rendered = grid.type(grid.props);
  const pinnedRows = rendered.props.children.props.children.props.children[0];
  expect(pinnedRows.map((row: { props: { chainId: number } }) => row.props.chainId)).toEqual([SOLANA_CHAIN_ID, 1]);
  grid.props.onSelectNetwork(SOLANA_CHAIN_ID);
  expect(mocks.setSelected).toHaveBeenCalledWith(SOLANA_CHAIN_ID);

  mocks.allowedNetworks = [1];
  const restricted = NetworkSelector().props.children[1].props.children[2];
  const restrictedRows = restricted.type(restricted.props).props.children.props.children.props.children;
  expect([...restrictedRows[0], ...restrictedRows[3]].map((row: { props: { chainId: number } }) => row.props.chainId)).toEqual([1]);
});

it.each([undefined, [1]].map(allowedNetworks => ({ allowedNetworks })))(
  'search uses the same caller network eligibility: $allowedNetworks',
  ({ allowedNetworks }) => {
    mocks.allowedNetworks = allowedNetworks;
    mocks.searching = true;
    const search = NetworkSelector().props.children[2];
    const rendered = search.type(search.props);
    const rows = rendered.props.children.props.children;
    expect(rows.map((row: { key: string }) => Number(row.key))).toEqual(allowedNetworks ? [] : [SOLANA_CHAIN_ID]);
  }
);
