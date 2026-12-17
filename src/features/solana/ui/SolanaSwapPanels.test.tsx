import { useCallback, useEffect, useRef } from 'react';

import { address as solanaAddress } from '@solana/addresses';
import { formatUnits, parseUnits } from 'viem';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type SolanaAssetId } from '@/__swaps__/types/assets';
import { NATIVE_SOL_ADDRESS, WRAPPED_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import { SOLANA_MAINNET_CHAIN } from '@/features/solana/core/chainId';
import { toRouteAsset } from '@/features/solana/core/swap';
import { type SolanaBalancesData } from '@/features/solana/data/solanaBalancesStore';
import { getTokenSearchItems, toSwapSearchAssetDeployments } from '@/features/token-search/core/tokenSearch';
import { type AssetBalance, type AssetBalanceReference } from '@/resources/assets/assetBalance';

import { SolanaSwapBottomPanel, SolanaSwapQuoteDetails } from './SolanaSwapPanels';
import { useSolanaSwapController } from './useSolanaSwapController';

type Effect = () => void | (() => void);
type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
type Element = { type: unknown; props: { children?: unknown; [key: string]: unknown } };

// Run the controller's hooks without mounting native views (same approach as the EVM lifecycle tests).
const hooks = vi.hoisted(() => ({ slots: [] as Slot[], cursor: 0, dirty: false, effects: [] as (() => void)[] }));
const restoreAssetRequire = await vi.hoisted(async () => {
  const { default: Module } = await import('node:module');
  const loader = Module as typeof Module & { _load: (request: string, ...args: unknown[]) => unknown };
  const original = loader._load;
  const spy = vi
    .spyOn(loader, '_load')
    .mockImplementation((request, ...args) => (request === '@/assets/swapSpinner.png' ? 0 : original.call(loader, request, ...args)));
  return () => spy.mockRestore();
});
afterAll(restoreAssetRequire);
const mocks = vi.hoisted(() => ({
  prepare: vi.fn(),
  execute: vi.fn(),
  holdings: {} as Record<string, AssetBalance>,
  navigate: vi.fn(),
  addRecentSwap: vi.fn(),
  feeFormat: vi.fn(() => '$0.00'),
  queued: undefined as { status: string } | undefined,
  balancesData: undefined as SolanaBalancesData | undefined,
}));
vi.mock('react', () => {
  const slot = () => {
    const index = hooks.cursor;
    hooks.cursor += 1;
    return (hooks.slots[index] ??= {});
  };
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[]) => !a || b.some((value, i) => !Object.is(value, a[i]));
  const react = {
    useState: (initial: unknown) => {
      const state = slot();
      if (!('value' in state)) state.value = typeof initial === 'function' ? initial() : initial;
      return [
        state.value,
        (next: unknown) => {
          const value = typeof next === 'function' ? next(state.value) : next;
          if (!Object.is(value, state.value)) {
            state.value = value;
            hooks.dirty = true;
          }
        },
      ];
    },
    useRef: (initial: unknown) => {
      const state = slot();
      return (state.value ??= { current: initial });
    },
    useCallback: (callback: unknown, deps: readonly unknown[]) => {
      const state = slot();
      if (changed(state.deps, deps)) {
        state.value = callback;
        state.deps = deps;
      }
      return state.value;
    },
    useEffect: (effect: Effect, deps: readonly unknown[]) => {
      const state = slot();
      if (changed(state.deps, deps)) {
        state.deps = deps;
        hooks.effects.push(() => {
          state.cleanup?.();
          state.cleanup = effect() || undefined;
        });
      }
    },
  };
  return { ...react, default: react, useLayoutEffect: react.useEffect };
});
vi.mock('react-native', () => ({ ScrollView: 'ScrollView', View: 'View', Platform: { OS: 'ios' } }));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'AnimatedView' },
  useAnimatedRef: () => useRef(null),
  useDerivedValue: (fn: () => unknown) => ({
    get value() {
      return fn();
    },
  }),
  useAnimatedStyle: (fn: () => unknown) => fn(),
  runOnJS: (fn: unknown) => fn,
  runOnUI: (fn: unknown) => fn,
  withSpring: (value: number, _config: unknown, done?: (finished: boolean) => void) => {
    done?.(true);
    return value;
  },
  withTiming: (value: number) => value,
  useSharedValue: (initial: unknown) => {
    const ref = useRef<{ value: unknown; modify: (fn: (value: unknown) => unknown) => void } | null>(null);
    if (!ref.current) {
      let value = initial;
      ref.current = {
        get value() {
          return value;
        },
        set value(next) {
          if (JSON.stringify(value) !== JSON.stringify(next)) {
            value = next;
            hooks.dirty = true;
          }
        },
        modify(fn) {
          this.value = fn(this.value);
        },
      };
    }
    return ref.current;
  },
  useAnimatedReaction: (prepare: () => unknown, react: (current: unknown, previous: unknown) => void) => {
    const prev = useRef<unknown>(null);
    hooks.effects.push(() => {
      const next = prepare();
      if (JSON.stringify(next) !== JSON.stringify(prev.current)) {
        const before = prev.current;
        prev.current = next;
        react(next, before);
      }
    });
  },
}));
vi.mock('react-native-turbo-haptics', () => ({ triggerHaptics: vi.fn() }));
vi.mock('use-debounce', () => ({
  useDebouncedCallback: (fn: (...args: unknown[]) => void, delay: number) => {
    const latest = useRef(fn);
    latest.current = fn;
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);
    return useCallback(
      (...args: unknown[]) => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => latest.current(...args), delay);
      },
      [delay]
    );
  },
}));
vi.mock('@/hooks/reanimated/useAnimatedInterval', () => ({
  useAnimatedInterval: ({ onIntervalWorklet, intervalMs }: { onIntervalWorklet: () => void; intervalMs: number }) => {
    const latest = useRef(onIntervalWorklet);
    latest.current = onIntervalWorklet;
    const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
    const stop = () => {
      clearInterval(timer.current);
      timer.current = undefined;
    };
    const start = () => {
      if (!timer.current) timer.current = setInterval(() => latest.current(), intervalMs);
    };
    useEffect(() => stop, []);
    return {
      start,
      stop,
      pause: stop,
      restart: () => {
        stop();
        start();
      },
    };
  },
}));
vi.mock('@/state/performance/performance', () => ({ startTimeToSignTracking: vi.fn() }));
vi.mock('@/__swaps__/utils/decimalFormatter', () => ({ valueBasedDecimalFormatter: ({ amount }: { amount: string }) => String(amount) }));
vi.mock('@/__swaps__/utils/swaps', () => ({
  extractColorValueForColors: () => ({
    color: { light: '#7057E8', dark: '#A18AFF' },
    highContrastColor: { light: '#7057E8', dark: '#A18AFF' },
    textColor: { light: '#fff', dark: '#fff' },
  }),
  clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)),
  trimTrailingZeros: (value: unknown) => String(value),
  stripNonDecimalNumbers: (value: string) => value.replace(/[^0-9.]/g, ''),
}));
vi.mock('@/__swaps__/utils/flipAssets', () => ({
  getInputValuesForSliderPositionWorklet: ({
    selectedInputAsset,
    percentageToSwap,
  }: {
    selectedInputAsset?: { maxSwappableAmount: string };
    percentageToSwap: number;
  }) => ({ inputAmount: String(Number(selectedInputAsset?.maxSwappableAmount ?? 0) * percentageToSwap), inputNativeValue: '0' }),
}));
vi.mock('@/components/animations/animationConfigs', () => ({
  SPRING_CONFIGS: { sliderConfig: {}, snappySpringConfig: {} },
  TIMING_CONFIGS: { fadeConfig: {} },
}));
vi.mock('@/__swaps__/screens/Swap/components/SwapNavbar', () => ({ SwapNavbarView: 'Navbar' }));
vi.mock('@/__swaps__/screens/Swap/components/SwapWarning', () => ({ SwapWarningView: 'Warning' }));
vi.mock('@/__swaps__/screens/Swap/constants', () => ({
  REVIEW_SHEET_HEIGHT: 412,
  BOTTOM_ACTION_BAR_HEIGHT: 80,
  CUSTOM_KEYBOARD_HEIGHT: 200,
  SCRUBBER_WIDTH: 0,
  SLIDER_WIDTH: 100,
  SLIDER_COLLAPSED_HEIGHT: 1,
  SLIDER_HEIGHT: 1,
  SLIDER_ROUND_THRESHOLD_START: 0.01,
  SLIDER_ROUND_THRESHOLD_END: 0.99,
  snappySpringConfig: {},
}));
vi.mock('@/components/animations/AnimatedSpinner', () => ({ AnimatedSpinner: 'Spinner' }));
vi.mock('@/components/animations/ButtonPressAnimation', () => ({ ButtonPressAnimation: 'Button' }));
vi.mock('@/__swaps__/screens/Swap/components/GasButton', () => ({
  GasFeeRow: 'GasFeeRow',
  SelectedGasView: 'SelectedGasView',
}));
vi.mock('@/__swaps__/screens/Swap/components/SwapActionButton', () => ({ SwapActionButton: 'SwapActionButton' }));
vi.mock('@/components/buttons/useHoldToActivate', () => ({
  useHoldToActivate: ({ onActivate, duration }: { onActivate: () => void; duration: number }) => ({
    holdProgress: { value: 0 },
    gestureHandlerProps: { onLongPressJS: onActivate, longPressDuration: duration },
  }),
}));
vi.mock('@/components/layout', () => ({ Page: 'Page' }));
vi.mock('@/components/navbar/Navbar', () => ({ navbarHeight: 50 }));
vi.mock('@/design-system', () => ({
  Box: 'Box',
  Separator: 'Separator',
  Text: 'Text',
  useColorMode: () => ({ isDarkMode: false }),
  useForegroundColor: () => 'blue',
}));
vi.mock('@/features/currency/utils/nativeDisplay', () => ({
  convertAmountToNativeDisplay: () => '$0',
  addSymbolToNativeDisplayWorklet: (value: unknown) => String(value),
  convertAmountToNativeDisplayWorklet: mocks.feeFormat,
}));
vi.mock('@/features/solana/data/mvpTrades', () => ({
  prepareSwapTrade: mocks.prepare,
  executeMvpTrade: mocks.execute,
}));
vi.mock('@/features/solana/data/pendingTransactions', () => ({ getRelayV2Transaction: () => mocks.queued }));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({
  useSolanaWalletBalances: () => ({ data: mocks.balancesData }),
  useSolanaBalancesStore: { getState: () => ({ fetch: vi.fn().mockResolvedValue(null) }) },
}));
vi.mock('@/features/wallet/data/enableSolanaAccount', () => ({
  getEnabledSolanaAccount: () => ({ address: 'EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS' }),
}));
vi.mock('@/helpers/alert', () => ({ WrappedAlert: { alert: vi.fn() } }));
vi.mock('@/helpers/utilities', () => ({
  convertAmountToBalanceDisplay: (amount: string, asset: { symbol: string }) => `${amount} ${asset.symbol}`,
  handleSignificantDecimals: (amount: string) => amount,
  handleSignificantDecimalsWorklet: (amount: string) => amount,
}));
vi.mock('@/languages', () => ({
  t: (key: string) => key,
  l: {
    exchange: { quote_errors: { no_quote_available: 'No quote available' } },
    gas: { network_fee: 'Est. Network Fee' },
    swap: {
      gas: { network_fee: 'Network Fee' },
      actions: { enter_amount: 'Enter amount', insufficient_funds: 'Insufficient funds', fetching_prices: 'Fetching', review: 'Review' },
    },
  },
}));
vi.mock('@/logger', () => ({ logger: { warn: vi.fn() } }));
vi.mock('@/navigation/Navigation', () => ({ default: { goBack: mocks.navigate } }));
vi.mock('@/__swaps__/screens/Swap/components/SwapBottomPanelFrame', () => ({ SwapBottomPanelFrame: 'Frame', SwapActionRow: 'ActionRow' }));
vi.mock('@/__swaps__/screens/Swap/hooks/useAnimatedSwapStyles', () => ({ useAnimatedSwapStyles: () => ({}) }));
vi.mock('@/__swaps__/screens/Swap/hooks/useSwapWarning', () => ({ SwapWarningType: { none: 0, no_quote_available: 1 } }));
vi.mock('@/__swaps__/screens/Swap/hooks/useSwapTextStyles', () => ({ useSwapTextStyles: () => ({}) }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      getChainsLabel: () => ({ 8453: 'Base', 1399811149: 'Solana' }),
      getChainsNativeAsset: () => ({ 8453: { address: 'eth', decimals: 18 } }),
    }),
  },
}));
vi.mock('@/resources/assets/assetBalance', () => ({
  useAssetBalance: (ref: AssetBalanceReference | null) => {
    if (!ref) return undefined;
    const data = mocks.balancesData;
    const item = data?.currency === 'USD' && data.address === selection.address ? data.balances.get(ref.uniqueId) : undefined;
    if (item)
      return {
        balance: item.balance,
        symbol: item.symbol,
        nativePrice: item.native.price?.amount,
      };
    return mocks.holdings[ref.uniqueId];
  },
}));
vi.mock('@/state/assets/userAssets', () => ({ useUserAssetsStore: () => null, userAssetsActions: { getUserAsset: () => undefined } }));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({ userAssetsStoreManager: () => 'USD' }));
vi.mock('@/utils/safeAreaInsetValues', () => ({ default: { top: 0, bottom: 0 } }));
vi.mock('@rainbow-me/solana-sdk', () => ({ isTerminalStatus: () => false, SolanaCluster: { Mainnet: 'mainnet' } }));

let tree: unknown;
let currentController: ReturnType<typeof useSolanaSwapController>;
vi.mock('./SolanaSwapProvider', () => ({ useSolanaSwapContext: () => currentController }));
const selection = {
  address: 'EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS',
  inputAsset: TEST_SWAP_ASSETS['base-eth'],
  outputAsset: TEST_SWAP_ASSETS['sol'],
  amount: '0.001',
} as Parameters<typeof useSolanaSwapController>[0];
function TestFlow() {
  currentController = useSolanaSwapController(selection, 'USD');
  return [SolanaSwapQuoteDetails(), SolanaSwapBottomPanel()];
}
function render() {
  let renders = 0;
  do {
    renders += 1;
    if (renders > 25) throw new Error('Controller did not settle');
    hooks.cursor = 0;
    hooks.dirty = false;
    tree = TestFlow();
    hooks.effects.splice(0).forEach(effect => effect());
  } while (hooks.dirty);
}
async function advance(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
  render();
}
function find(type: unknown, node: unknown = tree): Element | undefined {
  if (Array.isArray(node)) return node.map(child => find(type, child)).find(Boolean);
  if (!node || typeof node !== 'object' || !('props' in node)) return undefined;
  const element = node as Element;
  if (element.type === type) return element;
  return find(type, element.props.children ?? null) ?? find(type, element.props.fee ?? null);
}
function required(type: string): Element {
  const element = find(type);
  if (!element) throw new Error(`Missing ${type}`);
  return element;
}
function activeSearch() {
  return currentController.inputProgress.value > 0 ? 'input' : currentController.outputProgress.value > 0 ? 'output' : null;
}
function controls() {
  return currentController;
}
function review() {
  return required('SwapActionButton');
}
function quote(inputAsset: 'base-eth' | 'bonk' = 'base-eth') {
  const input = inputAsset === 'base-eth' ? 1000000000000000n : 10000000000n;
  return {
    account: { address: 'EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS' },
    inputAsset: TEST_SWAP_ASSETS[inputAsset],
    sourceChain: inputAsset === 'base-eth' ? 'evm' : 'solana',
    outputAsset: TEST_SWAP_ASSETS['sol'],
    input,
    networkFeeLamports: inputAsset === 'base-eth' ? 0n : 15000n,
    prepared: {
      executionId: 'test-execution',
      review: {
        inputAmount: input,
        sponsorship: 'full',
        gasless: inputAsset === 'base-eth',
        expiresAt: BigInt(Math.floor(Date.now() / 1000)) + 60n,
        output: { asset: toRouteAsset(TEST_SWAP_ASSETS.sol), decimals: 9, amount: 20000000n, minimumAmount: 19000000n },
      },
    },
  };
}

function setBalances(balances: Record<string, bigint>) {
  mocks.holdings = {};
  for (const [id, quantity] of Object.entries(balances)) {
    const asset = Object.entries(TEST_SWAP_ASSETS).find(([key, asset]) => key === id || asset.uniqueId === id)?.[1];
    const ref = asset ?? { uniqueId: id };
    const amount = formatUnits(quantity, asset?.decimals ?? 6);
    mocks.holdings[ref.uniqueId] = {
      symbol: asset?.symbol,
      balance: { amount, display: `${amount} ${asset?.symbol ?? ''}` },
      nativePrice: undefined,
    };
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  selection.inputAsset = TEST_SWAP_ASSETS['base-eth'];
  selection.outputAsset = TEST_SWAP_ASSETS.sol;
  selection.amount = '0.001';
  hooks.slots = [];
  hooks.cursor = 0;
  hooks.effects = [];
  hooks.dirty = false;
  mocks.balancesData = undefined;
  mocks.feeFormat.mockClear();
  mocks.prepare.mockReset();
  mocks.execute.mockReset();
  mocks.queued = undefined;
  mocks.navigate.mockReset();
  mocks.addRecentSwap.mockReset();
  mocks.holdings = {};
  setBalances({ 'base-eth': 10000000000000000n, 'sol': 20000000n, 'usdc': 0n, 'bonk': 0n });
});
afterEach(() => {
  hooks.slots.forEach(slot => slot.cleanup?.());
  vi.useRealTimers();
});

it('recovers automatically after a slider-triggered quote failure without keeping the old output', async () => {
  mocks.prepare
    .mockResolvedValueOnce(quote())
    .mockRejectedValueOnce(new Error('Balance RPC unavailable'))
    .mockImplementation(async () => quote());
  render();
  await advance(500);
  expect((review().props.disabled as { value: boolean }).value).toBe(false);
  controls().isQuoteStale.value = 1;
  controls().SwapInputController.quoteFetchingInterval.stop();
  render();
  controls().changeAmount('0.002');
  render();
  expect((review().props.disabled as { value: boolean }).value).toBe(true);
  await advance(500);
  expect(find('Warning')).toBeDefined();
  // The output card receives zero after failure; no previous quote is offered for review.
  expect(currentController.outputAmount).toBe('0');
  await advance(12000);
  await advance(500);
  expect(mocks.prepare).toHaveBeenLastCalledWith(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.002');
  expect((review().props.disabled as { value: boolean }).value).toBe(false);
  expect(find('Warning')).toBeUndefined();
});

it('does not let a background balance refresh disable a valid quote', async () => {
  mocks.prepare.mockImplementation(async () => quote());
  render();
  await advance(500);
  expect((review().props.disabled as { value: boolean }).value).toBe(false);
  // Failed refreshes leave the matching cached holdings intact.
  await advance(30000);
  await advance(500);
  expect((review().props.disabled as { value: boolean }).value).toBe(false);
  expect(find('Warning')).toBeUndefined();
});

it('requests a replacement when the slider or Max selects the same amount again', async () => {
  mocks.prepare.mockImplementation(async () => quote());
  render();
  await advance(500);
  expect((review().props.disabled as { value: boolean }).value).toBe(false);
  controls().changeAmount('0.001');
  render();
  expect((review().props.disabled as { value: boolean }).value).toBe(true);
  await advance(500);
  expect(mocks.prepare).toHaveBeenCalledTimes(2);
  expect((review().props.disabled as { value: boolean }).value).toBe(false);
});

it.each(['base-eth', 'bonk'] as const)('shows the user-paid %s fee in review, using SOL when fiat metadata is missing', async input => {
  selection.inputAsset = TEST_SWAP_ASSETS[input];
  selection.amount = input === 'bonk' ? '100000' : '0.001';
  setBalances({ 'base-eth': 10000000000000000n, 'sol': 20000000n, 'bonk': 10000000000n });
  mocks.prepare.mockResolvedValue(quote(input));
  render();
  await advance(500);
  (review().props.onPressJS as () => void)();
  render();
  function fee(node: unknown): Element | undefined {
    if (Array.isArray(node)) return node.map(fee).find(Boolean);
    if (!node || typeof node !== 'object' || !('props' in node)) return undefined;
    const el = node as Element;
    return el.props.testID === 'solana-swap-network-fee' ? el : fee(el.props.children);
  }
  expect(fee(tree)?.props.children).toBe(input === 'base-eth' ? '$0.00' : '0.000015 SOL');
});

it.each(['USD', 'EUR'] as const)('uses SOL pricing only when balances match the selected currency (%s)', async balanceCurrency => {
  selection.inputAsset = TEST_SWAP_ASSETS['bonk'];
  selection.amount = '100000';
  mocks.balancesData = {
    address: solanaAddress(selection.address),
    currency: balanceCurrency,
    balances: new Map([
      [
        `${NATIVE_SOL_ADDRESS}_1399811149`,
        {
          assetId: `solana:mainnet/native:${NATIVE_SOL_ADDRESS}`,
          address: NATIVE_SOL_ADDRESS,
          chainId: 1399811149,
          isNativeAsset: true,
          uniqueId: `${NATIVE_SOL_ADDRESS}_1399811149` as SolanaAssetId,
          symbol: 'SOL',
          name: 'Solana',
          decimals: 9,
          balance: { amount: '0.1', display: '' },
          native: { balance: { amount: '1', display: '' }, price: { amount: 200, display: '$200.00' } },
        },
      ],
    ]),
  };
  setBalances({ sol: 20000000n, bonk: 10000000000n });
  mocks.prepare.mockResolvedValue(quote('bonk'));
  render();
  await advance(500);
  expect(mocks.feeFormat.mock.lastCall).toEqual(balanceCurrency === 'USD' ? ['0.003', 'USD', true] : undefined);
});

it('shows a read-only fee beside the shared action button before review and preserves hold-to-submit', async () => {
  selection.inputAsset = TEST_SWAP_ASSETS['bonk'];
  selection.amount = '100000';
  setBalances({ sol: 20000000n, bonk: 10000000000n });
  mocks.prepare.mockResolvedValue(quote('bonk'));
  render();
  expect(required('GasFeeRow').props.children).toMatchObject({ props: { children: '--' } });
  await advance(500);
  const gas = required('GasFeeRow');
  expect(gas.props.children).toMatchObject({ props: { children: '0.000015 SOL' } });
  expect(gas.props.onPress).toBeUndefined();
  expect(review().props.icon).toEqual({ value: '􀕹' });
  expect(review().props.iconStyle).toEqual({ display: 'flex' });
  expect(review().props.onLongPressJS).toBeUndefined();
  (review().props.onPressJS as () => void)();
  render();
  expect(mocks.execute).not.toHaveBeenCalled();
  // Fee visibility is driven by the shared action-row animation during review.
  expect(review().props.testID).toBe('solana-swap-confirm');
  expect(review().props.icon).toEqual({ value: '􀎽' });
  expect(review().props.onPressJS).toBeUndefined();
  expect(review().props.longPressDuration).toBe(400);
  (review().props.onLongPressJS as () => void)();
  await advance(0);
  expect(mocks.execute).toHaveBeenCalledTimes(1);
});

it('preserves the icon column while hiding its glyph during fetching, like EVM', async () => {
  mocks.prepare.mockImplementation(async () => quote());
  render();
  expect(review().props.label).toBe('Fetching');
  expect(review().props.icon).toEqual({ value: '' });
  expect(review().props.iconStyle).toEqual({ display: 'none' });
  await advance(500);
  expect(review().props.icon).toEqual({ value: '􀕹' });
  expect(review().props.iconStyle).toEqual({ display: 'flex' });
  controls().changeAmount('0.002');
  render();
  expect(review().props.icon).toEqual({ value: '' });
  expect(review().props.iconStyle).toEqual({ display: 'none' });
});

it.each([
  ['base-eth', true],
  ['bonk', false],
  ['bonk', true],
] as const)('marks %s network fees Free when sponsored=%s', async (input, sponsored) => {
  selection.inputAsset = TEST_SWAP_ASSETS[input];
  selection.amount = input === 'bonk' ? '100000' : '0.001';
  setBalances({ 'base-eth': 10000000000000000n, 'sol': 20000000n, 'bonk': 10000000000n });
  const prepared = quote(input);
  prepared.prepared.review.gasless = sponsored;
  prepared.networkFeeLamports = sponsored ? 0n : 15000n;
  mocks.prepare.mockResolvedValue(prepared);
  render();
  expect(find('SelectedGasView')).toBeUndefined();
  await advance(500);
  const gas = required('GasFeeRow');
  expect(find('SelectedGasView')?.props.sponsored).toBe(sponsored ? true : undefined);
  expect(gas).toMatchObject({
    props: {
      sponsored,
      children: {
        props: {
          children: sponsored ? '--' : '0.000015 SOL',
          style: { textDecorationLine: sponsored ? 'line-through' : undefined },
        },
      },
    },
  });
  controls().changeAmount(selection.amount);
  render();
  expect(find('SelectedGasView')).toBeUndefined();
});

it('selects two arbitrary Solana tokens through the shared picker and quotes their exact descriptors', async () => {
  const listAssets = getTokenSearchItems({
    sections: [
      {
        type: 'SECTION_TYPE_TOKENS',
        items: [
          {
            id: 'jup',
            token: {
              symbol: 'JUP',
              instances: [{ assetId: `${SOLANA_MAINNET_CHAIN}/token:JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`, decimals: 6 }],
            },
          },
          {
            id: 'wsol',
            token: {
              symbol: 'WSOL',
              instances: [{ assetId: `${SOLANA_MAINNET_CHAIN}/token:${WRAPPED_SOL_ADDRESS}`, decimals: 9 }],
            },
          },
        ],
      },
    ],
  }).flatMap(item => toSwapSearchAssetDeployments(item, {}, true));
  const tokens = listAssets;
  setBalances({ [tokens[0].uniqueId]: 1234567n, sol: 20000000n });
  mocks.prepare.mockResolvedValue({ ...quote(), inputAsset: tokens[0], outputAsset: tokens[1], sourceChain: 'solana' });
  render();
  currentController.SwapNavigation.handleInputPress();
  render();
  currentController.selectListAsset(listAssets[0], activeSearch() === 'output');
  render();
  currentController.SwapNavigation.handleOutputPress();
  render();
  currentController.selectListAsset(listAssets[1], activeSearch() === 'output');
  render();
  controls().changeAmount('1.234567');
  render();
  await advance(500);
  expect(mocks.prepare).toHaveBeenLastCalledWith(tokens[0], tokens[1], '1.234567');
  expect(mocks.prepare.mock.lastCall?.[0]).toBe(listAssets[0]);
  expect(mocks.prepare.mock.lastCall?.[1]).toBe(listAssets[1]);
});

it.each(['accepted', 'uncertain'])('returns to the wallet after a queued %s submission and allows another swap', async outcome => {
  const output = { ...TEST_SWAP_ASSETS.sol, highLiquidity: true, isRainbowCurated: true, colors: { primary: '#9945FF' } };
  selection.outputAsset = output;
  mocks.prepare.mockResolvedValue({ ...quote(), outputAsset: output });
  mocks.execute.mockImplementation(async () => {
    mocks.queued = { status: 'pending' };
    if (outcome === 'uncertain') throw new Error('response lost');
  });
  render();
  await advance(500);
  (review().props.onPressJS as () => void)();
  render();
  (review().props.onLongPressJS as () => void)();
  await advance(0);
  expect(mocks.navigate).toHaveBeenCalledTimes(1);
  expect(mocks.addRecentSwap).toHaveBeenCalledTimes(outcome === 'accepted' ? 1 : 0);
  expect(mocks.addRecentSwap.mock.lastCall?.[0]).toBe(outcome === 'accepted' ? output : undefined);
  hooks.slots.forEach(slot => slot.cleanup?.());
  hooks.slots = [];
  hooks.effects = [];
  render();
  await advance(500);
  expect(review().props.testID).toBe('solana-swap-review-button');
  expect(review().props.disabled).toEqual({ value: false });
});

it('allows a Solana input and an EVM output through the picker and uses them when quoting', async () => {
  selection.inputAsset = TEST_SWAP_ASSETS.bonk;
  mocks.prepare.mockResolvedValue(quote('bonk'));
  render();
  currentController.SwapNavigation.handleOutputPress();
  render();
  currentController.selectListAsset(TEST_SWAP_ASSETS['base-usdc'], activeSearch() === 'output');
  render();
  controls().changeAmount('0.001');
  render();
  await advance(500);
  expect(mocks.prepare).toHaveBeenLastCalledWith(TEST_SWAP_ASSETS.bonk, TEST_SWAP_ASSETS['base-usdc'], '0.001');
});

it('uses the shared keypad to edit exact input and the shared slider for Max', async () => {
  mocks.prepare.mockImplementation(async () => quote());
  render();
  await advance(500);
  controls().numberPad.addNumber(2);
  render();
  await advance(500);
  expect(mocks.prepare).toHaveBeenLastCalledWith(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.0012');
  controls().SwapInputController.setValueToMaxSwappableAmount();
  render();
  await advance(500);
  expect(mocks.prepare).toHaveBeenLastCalledWith(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.01');
});

it('keeps keypad input within the selected token precision before requesting a quote', async () => {
  selection.inputAsset = TEST_SWAP_ASSETS.bonk;
  selection.amount = '0.00123';
  mocks.prepare.mockResolvedValue(quote('bonk'));
  render();
  await advance(500);
  expect(mocks.prepare).toHaveBeenLastCalledWith(TEST_SWAP_ASSETS.bonk, TEST_SWAP_ASSETS.sol, '0.00123');
  mocks.prepare.mockClear();
  controls().numberPad.addNumber(4);
  render();
  await advance(500);
  expect(controls().SwapInputController.inputValues.value.inputAmount).toBe('0.00123');
  expect(mocks.prepare).not.toHaveBeenCalled();
});

it('discards a late quote after the user changes the amount', async () => {
  let resolveOld!: (value: ReturnType<typeof quote>) => void;
  mocks.prepare
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveOld = resolve;
        })
    )
    .mockImplementation(async () => ({ ...quote(), prepared: { ...quote().prepared, executionId: 'new-execution' } }));
  render();
  await advance(500);
  controls().changeAmount('0.002');
  render();
  await advance(500);
  const newest = controls().trade;
  resolveOld(quote());
  await advance(0);
  expect(controls().trade).toBe(newest);
  expect(controls().trade?.prepared.executionId).toBe('new-execution');
  expect((review().props.disabled as { value: boolean }).value).toBe(false);
});

it('expires a reviewed execution and requires a fresh review before signing', async () => {
  mocks.prepare.mockImplementation(async () => ({
    ...quote(),
    prepared: { ...quote().prepared, review: { ...quote().prepared.review, expiresAt: BigInt(Math.floor(Date.now() / 1000)) + 2n } },
  }));
  render();
  await advance(500);
  (review().props.onPressJS as () => void)();
  render();
  const confirm = review().props.onLongPressJS as () => void;
  await advance(2500);
  confirm();
  await advance(0);
  expect(mocks.execute).not.toHaveBeenCalled();
  expect(review().props.testID).toBe('solana-swap-review-button');
});

it('submits a reviewed execution only once while signing is in flight', async () => {
  let finish!: () => void;
  mocks.prepare.mockResolvedValue(quote());
  mocks.execute.mockImplementation(
    () =>
      new Promise<void>(resolve => {
        finish = resolve;
      })
  );
  render();
  await advance(500);
  (review().props.onPressJS as () => void)();
  render();
  const confirm = review().props.onLongPressJS as () => void;
  confirm();
  confirm();
  await advance(0);
  expect(mocks.execute).toHaveBeenCalledTimes(1);
  const trade = currentController.trade;
  currentController.SwapNavigation.handleInputPress();
  currentController.SwapNavigation.handleOutputPress();
  render();
  expect(activeSearch()).toBeNull();
  expect(currentController.trade).toBe(trade);
  expect(currentController.inputActionsDisabled.value).toBe(true);
  finish();
  await advance(0);
});

it('ignores a pending preparation after leaving the screen', async () => {
  let complete!: (value: ReturnType<typeof quote>) => void;
  mocks.prepare.mockImplementation(
    () =>
      new Promise(resolve => {
        complete = resolve;
      })
  );
  render();
  await advance(500);
  hooks.slots.forEach(slot => slot.cleanup?.());
  mocks.prepare.mockClear();
  complete(quote());
  await vi.advanceTimersByTimeAsync(30000);
  expect(mocks.prepare).not.toHaveBeenCalled();
  expect(mocks.execute).not.toHaveBeenCalled();
});

it('rounds a shared slider amount down to whole SDK token units', async () => {
  selection.inputAsset = TEST_SWAP_ASSETS.bonk;
  selection.amount = '0.00123';
  setBalances({ bonk: 123n, sol: 0n });
  mocks.prepare.mockResolvedValue(quote('bonk'));
  render();
  await advance(500);
  controls().SwapInputController.inputMethod.value = 'slider';
  controls().sliderXPosition.value = 50;
  render();
  controls().SwapInputController.onChangedPercentage(0.5);
  await advance(500);
  expect(mocks.prepare).toHaveBeenLastCalledWith(TEST_SWAP_ASSETS.bonk, TEST_SWAP_ASSETS.sol, '0.00061');
});

it('asks for an output instead of choosing a default and waits for selection before quoting', async () => {
  selection.outputAsset = null;
  mocks.prepare.mockResolvedValue(quote());
  render();
  expect(currentController.outputProgress.value).toBe(1);
  expect(currentController.internalSelectedOutputAsset.value).toBeNull();
  await advance(500);
  expect(mocks.prepare).not.toHaveBeenCalled();
  currentController.selectListAsset(TEST_SWAP_ASSETS.sol, activeSearch() === 'output');
  render();
  controls().changeAmount('0.001');
  render();
  await advance(500);
  expect(mocks.prepare).toHaveBeenLastCalledWith(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
});

it('uses the cached holding price when editing fiat through the shared controller', async () => {
  const ref = TEST_SWAP_ASSETS['base-eth'];
  mocks.holdings[ref.uniqueId].nativePrice = 2000;
  mocks.prepare.mockResolvedValue(quote());
  render();
  await advance(500);
  controls().focusedInput.value = 'inputNativeValue';
  controls().SwapInputController.inputMethod.value = 'inputNativeValue';
  controls().SwapInputController.inputValues.modify(values => ({ ...values, inputNativeValue: '4' }));
  render();
  await advance(500);
  expect(mocks.prepare.mock.lastCall?.slice(0, 2)).toEqual([TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol]);
  expect(parseUnits(mocks.prepare.mock.lastCall?.[2], 18)).toBe(2000000000000000n);
  expect(controls().outputQuotesAreDisabled.value).toBe(true);
});

it('updates Max from the selected cached balance without a separate balance fetch', async () => {
  mocks.prepare.mockResolvedValue(quote());
  render();
  await advance(500);
  setBalances({ 'base-eth': 20000000000000000n, 'sol': 20000000n });
  render();
  expect(controls().internalSelectedInputAsset.value?.maxSwappableAmount).toBe('0.02');
  controls().SwapInputController.setValueToMaxSwappableAmount();
  render();
  await advance(500);
  expect(mocks.prepare).toHaveBeenLastCalledWith(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.02');
});

it('opens selection through shared context and invalidates the previously reviewed execution', async () => {
  mocks.prepare.mockResolvedValue(quote());
  render();
  await advance(500);
  (review().props.onPressJS as () => void)();
  render();
  expect(currentController.reviewing).toBe(true);
  currentController.SwapNavigation.handleOutputPress();
  render();
  expect(activeSearch()).toBe('output');
  expect(currentController.trade).toBeNull();
  expect(currentController.reviewing).toBe(false);
  expect(mocks.execute).not.toHaveBeenCalled();
});

vi.mock('@/state/swaps/swapsStore', () => ({
  swapsStore: { getState: () => ({ selectedOutputChainId: 8453, addRecentSwap: mocks.addRecentSwap }), setState: vi.fn() },
}));

vi.mock('@/__swaps__/screens/Swap/navigateToSwaps', () => ({ navigateToSwaps: vi.fn() }));
vi.mock('@/features/solana/data/swapSelection', () => ({ useSolanaSwapSelection: { setState: vi.fn() } }));
vi.mock('@/__swaps__/utils/assets', () => ({ parseSearchAsset: vi.fn(({ searchAsset }: { searchAsset: unknown }) => searchAsset) }));

it('returns an EVM-only selection to the EVM provider without sending it to the SDK', async () => {
  const retained = {
    ...TEST_SWAP_ASSETS['base-usdc'],
    highLiquidity: true,
    isRainbowCurated: true,
    rainbowMetadataId: 123,
    mainnetAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as const,
    colors: { primary: '#2775CA' },
    networks: {
      ...TEST_SWAP_ASSETS['base-usdc'].networks,
      1: { address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as const, decimals: 6 },
    },
  };
  render();
  currentController.changeAmount('0.0123');
  currentController.SwapNavigation.handleOutputPress();
  render();
  currentController.selectListAsset(retained, activeSearch() === 'output');
  const { navigateToSwaps } = await import('@/__swaps__/screens/Swap/navigateToSwaps');
  const { useSolanaSwapSelection } = await import('@/features/solana/data/swapSelection');
  expect(navigateToSwaps).toHaveBeenLastCalledWith(
    expect.objectContaining({
      inputAmount: '0.0123',
      inputAsset: expect.objectContaining({ chainId: 8453, symbol: 'ETH' }),
      outputAsset: expect.objectContaining({ chainId: 8453, symbol: 'USDC' }),
    })
  );
  const { parseSearchAsset } = await import('@/__swaps__/utils/assets');
  expect(vi.mocked(parseSearchAsset).mock.lastCall?.[0].searchAsset).toBe(retained);
  expect(vi.mocked(navigateToSwaps).mock.lastCall?.[0]?.outputAsset).toMatchObject(retained);
  expect(useSolanaSwapSelection.setState).toHaveBeenLastCalledWith({ selection: null });
});

it.each(['input', 'output'] as const)(
  'uses the shared focus/cancel/close transitions for %s and resumes quotes only after closing',
  async side => {
    mocks.prepare.mockResolvedValue(quote());
    render();
    await advance(500);
    const open = side === 'input' ? 'handleInputPress' : 'handleOutputPress';
    const focus = side === 'input' ? 'handleFocusInputSearch' : 'handleFocusOutputSearch';
    currentController.SwapNavigation[open]();
    render();
    expect(activeSearch()).toBe(side);
    expect(currentController.trade).toBeNull();
    mocks.prepare.mockClear();
    currentController.SwapNavigation[focus]();
    render();
    expect((side === 'input' ? currentController.inputProgress : currentController.outputProgress).value).toBe(2);
    await advance(20000);
    expect(mocks.prepare).not.toHaveBeenCalled();
    currentController.SwapNavigation.handleExitSearch();
    render();
    expect(activeSearch()).toBe(side);
    expect((side === 'input' ? currentController.inputProgress : currentController.outputProgress).value).toBe(1);
    await advance(1000);
    expect(mocks.prepare).not.toHaveBeenCalled();
    currentController.SwapNavigation.handleExitSearch();
    render();
    expect(activeSearch()).toBeNull();
    await advance(500);
    expect(mocks.prepare).toHaveBeenCalledTimes(1);
    expect(currentController.trade).not.toBeNull();
  }
);

it('keeps an unselected output open after cancelling search, then closes after selection', async () => {
  selection.outputAsset = null;
  mocks.prepare.mockResolvedValue(quote());
  render();
  currentController.SwapNavigation.handleFocusOutputSearch();
  render();
  currentController.SwapNavigation.handleExitSearch();
  render();
  expect(currentController.outputProgress.value).toBe(1);
  currentController.SwapNavigation.handleExitSearch();
  render();
  expect(activeSearch()).toBe('output');
  await advance(1000);
  expect(mocks.prepare).not.toHaveBeenCalled();
  currentController.selectListAsset(TEST_SWAP_ASSETS.sol, activeSearch() === 'output');
  render();
  expect(activeSearch()).toBeNull();
  await advance(500);
  expect(mocks.prepare).toHaveBeenLastCalledWith(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
  expect(currentController.trade).not.toBeNull();
});

it('advances to the missing output when the first input is selected', () => {
  selection.inputAsset = null;
  selection.outputAsset = null;
  render();
  expect(currentController.inputProgress.value).toBe(1);
  currentController.selectListAsset(TEST_SWAP_ASSETS.bonk, activeSearch() === 'output');
  render();
  expect(activeSearch()).toBe('output');
  expect(currentController.outputProgress.value).toBe(1);
  expect(currentController.inputProgress.value).toBe(0);
  expect(currentController.outputProgress.value).toBe(1);
});

it('discards an in-flight quote when shared token search opens and fetches fresh after closing', async () => {
  let finish!: (value: ReturnType<typeof quote>) => void;
  mocks.prepare
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        })
    )
    .mockResolvedValue(quote());
  render();
  await advance(500);
  currentController.SwapNavigation.handleOutputPress();
  render();
  finish(quote());
  await advance(0);
  expect(activeSearch()).toBe('output');
  expect(currentController.trade).toBeNull();
  expect(mocks.execute).not.toHaveBeenCalled();
  currentController.SwapNavigation.handleExitSearch();
  render();
  await advance(500);
  expect(activeSearch()).toBeNull();
  expect(currentController.trade).not.toBeNull();
});

it('flips the common selected assets, clears the previous amount and invalidates the prepared execution', async () => {
  mocks.prepare.mockResolvedValue(quote());
  render();
  await advance(500);
  expect(currentController.trade).not.toBeNull();
  currentController.handleFlipAssets();
  render();
  expect(currentController.input?.uniqueId).toBe(TEST_SWAP_ASSETS.sol.uniqueId);
  expect(currentController.output?.uniqueId).toBe(TEST_SWAP_ASSETS['base-eth'].uniqueId);
  expect(currentController.internalSelectedInputAsset.value?.uniqueId).toBe(TEST_SWAP_ASSETS.sol.uniqueId);
  expect(Number(currentController.SwapInputController.inputValues.value.inputAmount)).toBe(0);
  expect(currentController.trade).toBeNull();
  expect(activeSearch()).toBeNull();
  expect(mocks.execute).not.toHaveBeenCalled();
});

it('dismissing the shared review panel requires a newly prepared execution before signing', async () => {
  mocks.prepare.mockResolvedValue(quote());
  render();
  await advance(500);
  currentController.startReview();
  render();
  const staleConfirm = currentController.submit;
  currentController.SwapNavigation.handleDismissReview();
  render();
  expect(currentController.reviewing).toBe(false);
  expect(currentController.trade).toBeNull();
  staleConfirm();
  await advance(0);
  expect(mocks.execute).not.toHaveBeenCalled();
  await advance(500);
  expect(currentController.trade).not.toBeNull();
  expect(currentController.reviewing).toBe(false);
});

it('keeps selection and review locked when shared flip/dismiss gestures fire during signing', async () => {
  mocks.prepare.mockResolvedValue(quote());
  mocks.execute.mockImplementation(
    () =>
      new Promise(() => {
        // Keep signing pending while the shared gestures fire.
      })
  );
  render();
  await advance(500);
  currentController.startReview();
  render();
  currentController.submit();
  await advance(0);
  currentController.handleFlipAssets();
  currentController.SwapNavigation.handleDismissReview();
  render();
  expect(currentController.input?.uniqueId).toBe(TEST_SWAP_ASSETS['base-eth'].uniqueId);
  expect(currentController.output?.uniqueId).toBe(TEST_SWAP_ASSETS.sol.uniqueId);
  expect(currentController.reviewing).toBe(true);
  expect(mocks.execute).toHaveBeenCalledOnce();
});

vi.mock('react-native-gesture-handler', () => ({ ScrollView: 'ScrollView' }));

it('a delayed quote callback uses the latest retained selection after changing tokens', async () => {
  mocks.prepare.mockResolvedValue(quote());
  render();
  const delayedFetch = currentController.SwapInputController.fetchQuote;
  const selected = { ...TEST_SWAP_ASSETS.bonk, highLiquidity: true, rainbowMetadataId: 4321 };
  currentController.selectListAsset(selected, true);
  render();
  mocks.prepare.mockClear();
  delayedFetch();
  await advance(0);
  expect(mocks.prepare.mock.lastCall?.[1]).toBe(selected);
});
