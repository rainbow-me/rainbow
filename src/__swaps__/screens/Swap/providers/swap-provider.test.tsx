import { useCallback, useEffect, useRef } from 'react';

import { formatUnits } from 'viem';
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';

import { type SelectedSwapAsset } from '@/__swaps__/types/assets';
import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { SwapAssetType } from '@/__swaps__/types/swap';
import { type getQuotePrice } from '@/__swaps__/utils/swaps';
import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { toRouteAsset } from '@/features/solana/core/swap';
import Routes from '@/navigation/routesNames';
import { type AssetBalance } from '@/resources/assets/assetBalance';
import { swapsStore } from '@/state/swaps/swapsStore';

import { SwapWarningType } from '../hooks/useSwapWarning';
import { useSwapController } from './swap-provider';

type Effect = () => void | (() => void);
type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };

// Run the controller's hooks without mounting native views (same approach as the EVM lifecycle tests).
const hooks = vi.hoisted(() => ({ slots: [] as Slot[], cursor: 0, dirty: false, effects: [] as (() => void)[] }));
const sharedWrites = vi.hoisted(() => ({ deferred: false, pending: [] as (() => void)[] }));
// Reanimated updates derived values after the worklet that changed their inputs. When on, they only update on the next render.
const derived = vi.hoisted(() => ({ lags: false }));
const mocks = vi.hoisted(() => ({
  prepare: vi.fn(),
  execute: vi.fn(),
  holdings: {} as Record<string, AssetBalance>,
  navigate: vi.fn(),
  handleAction: vi.fn(),
  previousRoute: 'WalletScreen',
  track: vi.fn(),
  defaultSlippage: vi.fn((_chainId: number) => '0.5'),
  addRecentSwap: vi.fn(),
  feeFormat: vi.fn(() => '$0.00'),
  queued: undefined as { status: string } | undefined,
  evmQuote: vi.fn(),
  quotePrice: vi.fn<typeof getQuotePrice>(() => null),
  evmExecute: vi.fn(),
  address: 'EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS' as string | null,
  walletId: 'wallet-a',
  currency: 'USD' as 'USD' | 'KRW',
  conversionRate: 1 as number | null,
  fetchConversion: vi.fn(),
}));
vi.mock('react', () => {
  const slot = () => {
    const index = hooks.cursor;
    hooks.cursor += 1;
    return (hooks.slots[index] ??= {});
  };
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[]) => !a || b.some((value, i) => !Object.is(value, a[i]));
  const react = {
    createContext: () => ({ Provider: 'Provider' }),
    useMemo: (fn: () => unknown) => fn(),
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
vi.mock('react-native', () => ({
  StyleSheet: { create: (v: unknown) => v },
  InteractionManager: { runAfterInteractions: (fn: () => void) => fn() },
  ScrollView: 'ScrollView',
  View: 'View',
  Platform: { OS: 'ios' },
}));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'AnimatedView' },
  useAnimatedRef: () => useRef(null),
  useDerivedValue: (fn: () => unknown) =>
    derived.lags
      ? { value: fn() }
      : {
          get value() {
            return fn();
          },
        },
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
          const apply = () => {
            if (JSON.stringify(value) !== JSON.stringify(next)) {
              value = next;
              hooks.dirty = true;
            }
          };
          if (sharedWrites.deferred) sharedWrites.pending.push(apply);
          else apply();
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
vi.mock('@/components/animations/animationConfigs', () => ({
  SPRING_CONFIGS: { sliderConfig: {}, snappySpringConfig: {} },
  TIMING_CONFIGS: { fadeConfig: {} },
}));
vi.mock('@/__swaps__/screens/Swap/constants', () => ({
  REVIEW_SHEET_HEIGHT: 412,
  INITIAL_SLIDER_POSITION: 0.5,
  REVIEW_SHEET_ROW_HEIGHT: 10,
  REVIEW_SHEET_ROW_GAP: 24,
  REVIEW_SHEET_SPONSORED_GAS_OFFSET: 68,
  BOTTOM_ACTION_BAR_HEIGHT: 80,
  CUSTOM_KEYBOARD_HEIGHT: 200,
  SCRUBBER_WIDTH: 0,
  SLIDER_WIDTH: 100,
  SLIDER_COLLAPSED_HEIGHT: 1,
  SLIDER_HEIGHT: 1,
  SLIDER_ROUND_THRESHOLD_START: 0.01,
  SLIDER_ROUND_THRESHOLD_END: 0.99,
  snappySpringConfig: {},
  highPriceImpactThreshold: 0.05,
  severePriceImpactThreshold: 0.1,
}));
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
vi.mock('@/helpers/alert', () => ({ WrappedAlert: { alert: vi.fn() } }));
vi.mock('@/helpers/utilities', () => ({
  convertRawAmountToDecimalFormat: (value: string, decimals: number) => formatUnits(BigInt(value), decimals),
  convertAmountToBalanceDisplay: (amount: string, asset: { symbol: string }) => `${amount} ${asset.symbol}`,
  handleSignificantDecimals: (amount: string) => amount,
  handleSignificantDecimalsWorklet: (amount: string) => amount,
}));
vi.mock('@/logger', () => ({ logger: { warn: vi.fn(), debug: vi.fn() } }));
vi.mock('@/navigation/Navigation', () => ({
  default: {
    getActiveRoute: () => ({ name: 'Swap' }),
    getState: () => ({ index: 1, routes: [{ name: mocks.previousRoute }, { name: 'Swap' }] }),
    goBack: mocks.navigate,
    handleAction: mocks.handleAction,
  },
}));
vi.mock('@/__swaps__/screens/Swap/hooks/useAnimatedSwapStyles', () => ({ useAnimatedSwapStyles: () => ({}) }));
vi.mock('@/__swaps__/screens/Swap/hooks/useSwapTextStyles', () => ({ useSwapTextStyles: () => ({}) }));

vi.mock('@/languages', async () => ({ t: (key: string) => key, l: (await import('@/languages/en_US.json')).default.translation }));
vi.mock('@/analytics', () => ({
  analytics: { track: mocks.track, event: { swapsSubmitted: 'swaps.submitted', swapsFailed: 'swaps.failed' } },
}));
vi.mock('@/features/config/stores/remoteConfig', () => ({ getRemoteConfig: () => ({ default_slippage_bips_chainId: {} }) }));
vi.mock('@/features/network/stores/backendNetworksStore', () => {
  const state = {
    getChainsNativeAsset: () => ({ 1: { symbol: 'ETH' }, 8453: { symbol: 'ETH' }, 1399811149: { symbol: 'SOL' } }),
    getSwapExactOutputSupportedChainIds: () => [1, 8453],
    getBridgeExactOutputSupportedChainIds: () => [1, 8453],
  };
  return { useBackendNetworksStore: Object.assign((select: (s: typeof state) => unknown) => select(state), { getState: () => state }) };
});
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({ useSolanaBalancesAddress: () => mocks.address }));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({
  userAssetsStoreManager: Object.assign(() => mocks.currency, { getState: () => ({ currency: mocks.currency }) }),
}));
vi.mock('@/features/currency/stores/currencyConversionStore', () => ({
  useCurrencyConversionStore: {
    getState: () => ({
      fetch: mocks.fetchConversion,
      getData: ({ toCurrency }: { toCurrency: string }) =>
        toCurrency === mocks.currency && mocks.conversionRate !== null
          ? { usdToNativeCurrencyConversionRate: mocks.conversionRate }
          : undefined,
    }),
  },
}));
vi.mock('@/state/internal/hooks/useStoreSharedValue', () => ({ useStoreSharedValue: () => ({ value: false }) }));
vi.mock('@/state/swaps/sponsoredSwapStore', () => ({ useIsSponsoredSwap: () => false }));
vi.mock('@/state/wallets/walletsStore', () => ({
  useWalletsStore: (select: (s: unknown) => unknown) => select({ selected: { id: mocks.walletId }, accountAddress: '0x123' }),
  getAccountAddress: () => '0x123',
}));
vi.mock('@/resources/assets/assetBalance', () => ({
  getAssetBalance: (asset: { uniqueId: string }) => mocks.holdings[asset.uniqueId],
}));
vi.mock('@/handlers/imgix', () => ({
  getSizedImageUrl: (url: string | undefined, size: number) =>
    url ? `https://rainbow.imgix.net/${encodeURIComponent(url)}?w=${size}` : undefined,
}));
vi.mock('@/__swaps__/utils/assets', () => ({
  parseSearchAsset: ({ searchAsset }: { searchAsset: SwapTokenListAsset }) => selected(searchAsset),
}));
vi.mock('@/__swaps__/utils/swaps', () => ({
  parseAssetAndExtend: ({ asset }: { asset: SwapTokenListAsset | null }) => (asset ? selected(asset) : null),
  extractColorValueForColors: () => ({}),
  clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)),
  trimTrailingZeros: (value: string) => (value.includes('.') ? value.replace(/\.?0+$/, '') : value),
  stripNonDecimalNumbers: (value: string) => value.replace(/[^0-9.]/g, ''),
  getCrossChainTimeEstimateWorklet: () => null,
  getQuoteServiceTimeWorklet: () => null,
  getDefaultSlippageWorklet: mocks.defaultSlippage,
  getQuotePrice: mocks.quotePrice,
  buildQuoteParams: (v: unknown) => v,
  niceIncrementFormatter: ({ inputAssetBalance, percentageToSwap }: { inputAssetBalance: string; percentageToSwap: number }) =>
    String(Number(inputAssetBalance) * percentageToSwap),
}));
vi.mock('@/__swaps__/screens/Swap/utils/executeEvmSwap', () => ({ executeEvmSwap: mocks.evmExecute }));
vi.mock('@/__swaps__/screens/Swap/utils/explainDisabledSwapOutput', () => ({ explainDisabledSwapOutput: vi.fn() }));
vi.mock('@rainbow-me/swaps', () => ({
  getQuote: mocks.evmQuote,
  getCrosschainQuote: mocks.evmQuote,
  SwapType: { wrap: 'wrap', unwrap: 'unwrap' },
}));
vi.mock('@/state/swaps/swapsStore', () => {
  let state: Record<string, unknown>;
  const store = Object.assign((select: (s: unknown) => unknown) => select(state), {
    getState: () => state,
    setState: (next: Record<string, unknown> | ((s: unknown) => Record<string, unknown>)) => {
      state = { ...state, ...(typeof next === 'function' ? next(state) : next) };
      hooks.dirty = true;
    },
  });
  return { swapsStore: store, useSwapsStore: store };
});
vi.mock('@/__swaps__/screens/Swap/navigateToSwaps', () => ({
  getSwapsNavigationParams: () => ({
    inputAsset: selection.inputAsset ? selected(selection.inputAsset) : null,
    outputAsset: selection.outputAsset ? selected(selection.outputAsset) : null,
    inputAmount: selection.amount,
    inputNativeValue: '0',
    inputMethod: 'inputAmount',
    lastTypedInput: 'inputAmount',
    focusedInput: 'inputAmount',
    slippage: '0.5',
    percentageToSell: 0,
  }),
}));

const selection = {
  inputAsset: TEST_SWAP_ASSETS['base-eth'] as SwapTokenListAsset | null,
  outputAsset: TEST_SWAP_ASSETS.sol as SwapTokenListAsset | null,
  amount: '0.001',
};
function selected(asset: SwapTokenListAsset): SelectedSwapAsset {
  const holding = mocks.holdings[asset.uniqueId];
  return {
    ...asset,
    balance: holding?.balance ?? { amount: '0', display: '0' },
    maxSwappableAmount: holding?.balance.amount ?? '0',
    nativePrice: holding?.nativePrice,
    native: {},
    color: {},
    highContrastColor: {},
    textColor: {},
  } as SelectedSwapAsset;
}
let current: ReturnType<typeof useSwapController>;
function TestController() {
  current = useSwapController();
  return null;
}
function render() {
  let count = 0;
  do {
    count += 1;
    if (count > 30) throw new Error('Controller did not settle');
    hooks.cursor = 0;
    hooks.dirty = false;
    TestController();
    hooks.effects.splice(0).forEach(effect => effect());
  } while (hooks.dirty);
}
function mount() {
  swapsStore.setState({
    inputAsset: selection.inputAsset ? selected(selection.inputAsset) : null,
    outputAsset: selection.outputAsset ? selected(selection.outputAsset) : null,
  });
  render();
}
async function advance(ms = 500) {
  await vi.advanceTimersByTimeAsync(ms);
  render();
}
function withDeferredSharedWrites<T>(callback: () => T): T {
  sharedWrites.deferred = true;
  try {
    return callback();
  } finally {
    sharedWrites.deferred = false;
    sharedWrites.pending.splice(0).forEach(write => write());
  }
}
function changeAmount(inputAmount: string) {
  current.SwapInputController.inputMethod.value = 'inputAmount';
  current.SwapInputController.inputValues.modify(v => ({ ...v, inputAmount }));
  render();
}
function quote(input = selection.inputAsset!, output = selection.outputAsset!, amount = selection.amount) {
  const units = BigInt(Math.round(Number(amount) * 10 ** input.decimals));
  return {
    account: { address: mocks.address, sourceEvmAddress: '0x123' },
    inputAsset: input,
    outputAsset: output,
    input: units,
    networkFee: 0n,
    accountReserve: 0n,
    hasEnoughFundsForGas: true,
    requestedGasless: true,
    prepared: {
      executionId: 'test-execution',
      review: {
        inputAmount: units,
        sponsorship: 'full',
        gasless: true,
        expiresAt: BigInt(Math.floor(Date.now() / 1000)) + 60n,
        output: { asset: toRouteAsset(output), decimals: output.decimals, amount: 20000000n, minimumAmount: 19000000n },
      },
    },
  };
}
beforeEach(() => {
  vi.useFakeTimers();
  hooks.slots = [];
  hooks.cursor = 0;
  hooks.effects = [];
  hooks.dirty = false;
  selection.inputAsset = TEST_SWAP_ASSETS['base-eth'];
  selection.outputAsset = TEST_SWAP_ASSETS.sol;
  selection.amount = '0.001';
  mocks.address = 'EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS';
  mocks.walletId = 'wallet-a';
  mocks.currency = 'USD';
  mocks.conversionRate = 1;
  mocks.fetchConversion
    .mockReset()
    .mockImplementation(async () => (mocks.conversionRate === null ? null : { usdToNativeCurrencyConversionRate: mocks.conversionRate }));
  mocks.queued = undefined;
  mocks.prepare.mockReset().mockImplementation(async () => quote());
  mocks.execute.mockReset();
  mocks.navigate.mockReset();
  mocks.handleAction.mockReset();
  mocks.previousRoute = 'WalletScreen';
  mocks.track.mockReset();
  mocks.defaultSlippage.mockReset().mockReturnValue('0.5');
  derived.lags = false;
  mocks.evmExecute.mockReset();
  mocks.quotePrice.mockReset().mockReturnValue(null);
  mocks.evmQuote
    .mockReset()
    .mockResolvedValue({ sellAmount: '1000000000000000', buyAmount: '1', buyAmountMinusFees: '1', swapType: 'swap' });
  mocks.holdings = {};
  for (const asset of Object.values(TEST_SWAP_ASSETS))
    mocks.holdings[asset.uniqueId] = {
      symbol: asset.symbol,
      balance: { amount: '10', display: `10 ${asset.symbol}` },
      nativePrice: undefined,
    };
  swapsStore.setState({
    inputAsset: null,
    outputAsset: null,
    quote: null,
    degenMode: false,
    slippage: '0.5',
    source: 'auto',
    addRecentSwap: mocks.addRecentSwap,
    setSlippage: vi.fn(),
  });
});
afterEach(() => {
  hooks.slots.forEach(s => s.cleanup?.());
  vi.useRealTimers();
});

const EVM_ICON = 'https://rainbowme-res.cloudinary.com/image/upload/eth.png';
const SOLANA_ICON = 'https://asset-images.defined.fi/sol.png';
function expectedIcons(url: string) {
  return {
    16: `https://rainbow.imgix.net/${encodeURIComponent(url)}?w=16`,
    36: `https://rainbow.imgix.net/${encodeURIComponent(url)}?w=36`,
  };
}

it('prepares initial EVM and Solana icon URLs before publishing selected shared values', () => {
  selection.inputAsset = { ...TEST_SWAP_ASSETS['base-eth'], icon_url: EVM_ICON };
  selection.outputAsset = { ...TEST_SWAP_ASSETS.sol, icon_url: SOLANA_ICON };
  mount();
  expect(current.internalSelectedInputAsset.value).toMatchObject({ icon_url: EVM_ICON, swapIconUrls: expectedIcons(EVM_ICON) });
  expect(current.internalSelectedOutputAsset.value).toMatchObject({ icon_url: SOLANA_ICON, swapIconUrls: expectedIcons(SOLANA_ICON) });
});

it('prepares selected tokens and their opposite asset together, including clearing and reselecting', () => {
  selection.inputAsset = null;
  selection.outputAsset = null;
  mount();
  expect(current.internalSelectedOutputAsset.value).toBeNull();
  const solana = { ...TEST_SWAP_ASSETS.sol, icon_url: SOLANA_ICON };
  const evm = selected({ ...TEST_SWAP_ASSETS['base-eth'], icon_url: EVM_ICON });
  current.setAsset({ asset: selected(solana), type: SwapAssetType.outputAsset }, evm);
  expect(current.internalSelectedInputAsset.value).toMatchObject({ swapIconUrls: expectedIcons(EVM_ICON) });
  expect(current.internalSelectedOutputAsset.value).toMatchObject({ swapIconUrls: expectedIcons(SOLANA_ICON) });
  current.setAsset({ asset: null, type: SwapAssetType.outputAsset });
  expect(current.internalSelectedOutputAsset.value).toBeNull();
  current.selectListAsset(solana, true);
  expect(current.internalSelectedOutputAsset.value).toMatchObject({ swapIconUrls: expectedIcons(SOLANA_ICON) });
});

it('retains prepared icons when flipping assets', () => {
  selection.inputAsset = { ...TEST_SWAP_ASSETS['base-eth'], icon_url: EVM_ICON };
  selection.outputAsset = { ...TEST_SWAP_ASSETS.sol, icon_url: SOLANA_ICON };
  mount();
  current.handleFlipAssets();
  render();
  expect(current.internalSelectedInputAsset.value).toMatchObject({ swapIconUrls: expectedIcons(SOLANA_ICON) });
  expect(current.internalSelectedOutputAsset.value).toMatchObject({ swapIconUrls: expectedIcons(EVM_ICON) });
});

it('rebuilds icon URLs during a wallet selection refresh and supports a missing icon', () => {
  selection.inputAsset = { ...TEST_SWAP_ASSETS['base-eth'], icon_url: EVM_ICON };
  mount();
  current.setAsset({
    asset: selected({ ...TEST_SWAP_ASSETS['base-eth'], icon_url: 'https://example.com/updated.png' }),
    type: SwapAssetType.inputAsset,
    didWalletChange: true,
  });
  expect(current.internalSelectedInputAsset.value).toMatchObject({ swapIconUrls: expectedIcons('https://example.com/updated.png') });
  current.selectListAsset({ ...TEST_SWAP_ASSETS.bonk, icon_url: undefined }, true);
  expect(current.internalSelectedOutputAsset.value).toMatchObject({ swapIconUrls: { 16: '', 36: '' } });
});

it('uses one controller and the existing selection store across EVM → SDK → EVM transitions', async () => {
  selection.outputAsset = TEST_SWAP_ASSETS['base-usdc'];
  selection.amount = '1';
  mount();
  await advance();
  const inputs = current.SwapInputController.inputValues;
  expect(mocks.evmQuote).toHaveBeenCalled();
  expect(mocks.prepare).not.toHaveBeenCalled();
  current.selectListAsset(TEST_SWAP_ASSETS.sol, true);
  render();
  await advance();
  expect(current.SwapInputController.inputValues).toBe(inputs);
  expect(current.isSdkRoute).toBe(true);
  expect(current.outputQuotesAreDisabled.value).toBe(true);
  expect(mocks.prepare).toHaveBeenCalled();
  expect(swapsStore.getState().outputAsset?.uniqueId).toBe(TEST_SWAP_ASSETS.sol.uniqueId);
  current.selectListAsset(TEST_SWAP_ASSETS['base-usdc'], true);
  render();
  await advance();
  expect(current.isSdkRoute).toBe(false);
  expect(current.SwapInputController.inputValues).toBe(inputs);
  expect(current.sdk.trade).toBeNull();
  expect(current.outputQuotesAreDisabled.value).toBe(false);
  expect(mocks.evmQuote).toHaveBeenCalledTimes(2);
});
it('keeps the EVM quote, review and execution parameters on the existing path', async () => {
  selection.outputAsset = TEST_SWAP_ASSETS['base-usdc'];
  mount();
  await advance();
  current.hasEnoughFundsForGas.value = true;
  expect(current.confirmButtonProps.value.disabled).toBe(false);
  current.SwapNavigation.handleSwapAction();
  current.SwapNavigation.handleSwapAction();
  await advance(0);
  expect(mocks.evmExecute).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'swap',
      parameters: expect.objectContaining({
        chainId: 8453,
        assetToSell: expect.objectContaining({ uniqueId: selection.inputAsset?.uniqueId }),
        assetToBuy: expect.objectContaining({ uniqueId: selection.outputAsset?.uniqueId }),
      }),
    })
  );
  expect(mocks.execute).not.toHaveBeenCalled();
});
it('retains complete picker descriptors and uses the shared state for arbitrary SDK tokens', async () => {
  mount();
  await advance();
  const input = { ...TEST_SWAP_ASSETS.bonk, name: 'Retained metadata', icon_url: 'icon', colors: { primary: '#fff' } };
  current.selectListAsset(input, false);
  current.selectListAsset(TEST_SWAP_ASSETS.usdc, true);
  render();
  changeAmount('1.23456');
  await advance();
  expect(mocks.prepare).toHaveBeenLastCalledWith(expect.objectContaining(input), expect.objectContaining(TEST_SWAP_ASSETS.usdc), '1.23456');
});
it('does not select Solana when the enabled account gate is closed', () => {
  selection.outputAsset = TEST_SWAP_ASSETS['base-usdc'];
  mocks.address = null;
  mount();
  current.selectListAsset(TEST_SWAP_ASSETS.sol, true);
  render();
  expect(swapsStore.getState().outputAsset?.uniqueId).toBe(TEST_SWAP_ASSETS['base-usdc'].uniqueId);
});
it('keeps quoting the Max shown when the balance grows, and reads the new balance on the next selection', async () => {
  selection.inputAsset = TEST_SWAP_ASSETS.usdc;
  mount();
  await advance();
  current.SwapInputController.setValueToMaxSwappableAmount();
  render();
  await advance();
  const holding = mocks.holdings[TEST_SWAP_ASSETS.usdc.uniqueId];
  mocks.holdings[TEST_SWAP_ASSETS.usdc.uniqueId] = { ...holding, balance: { amount: '20', display: '20 USDC' } };
  render();
  const quotes = mocks.prepare.mock.calls.length;
  await advance(12000);
  expect(mocks.prepare).toHaveBeenCalledTimes(quotes + 1);
  expect(mocks.prepare).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), '10');
  expect(current.SwapInputController.inputValues.value.inputAmount).toBe('10');

  current.selectListAsset(TEST_SWAP_ASSETS.bonk, false);
  render();
  current.selectListAsset(TEST_SWAP_ASSETS.usdc, false);
  render();
  expect(current.internalSelectedInputAsset.value).toMatchObject({ balance: { amount: '20' }, maxSwappableAmount: '20' });
});
it('discards a late preparation after an amount change', async () => {
  let finish!: (q: ReturnType<typeof quote>) => void;
  mocks.prepare
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        })
    )
    .mockImplementation(async () => ({ ...quote(), prepared: { ...quote().prepared, executionId: 'new' } }));
  mount();
  await advance();
  changeAmount('0.002');
  await advance();
  expect(current.sdk.trade?.prepared.executionId).toBe('new');
  finish(quote());
  await advance(0);
  expect(current.sdk.trade?.prepared.executionId).toBe('new');
});
it('applies an SDK quote and clears fetching when JS shared-value writes are deferred', async () => {
  mount();
  await advance();
  const next = quote();
  next.prepared.executionId = 'deferred-write';
  mocks.prepare.mockResolvedValueOnce(next);

  withDeferredSharedWrites(() => current.SwapInputController.fetchQuote());
  await advance(0);

  expect(current.sdk.trade?.prepared.executionId).toBe('deferred-write');
  expect(current.isFetching.value).toBe(false);
  expect(current.isQuoteStale.value).toBe(0);
  expect(Number(current.SwapInputController.inputValues.value.outputAmount)).toBe(0.02);
});
it('keeps only the newest SDK preparation when two requests start before shared writes flush', async () => {
  mount();
  await advance();
  let finishFirst!: (trade: ReturnType<typeof quote>) => void;
  let finishSecond!: (trade: ReturnType<typeof quote>) => void;
  mocks.prepare
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishFirst = resolve;
        })
    )
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishSecond = resolve;
        })
    );
  const params = {
    inputAsset: current.internalSelectedInputAsset,
    outputAsset: current.internalSelectedOutputAsset,
    inputAmount: selection.amount,
    outputAmount: 0,
    lastTypedInput: 'inputAmount' as const,
  };
  const [first, second] = withDeferredSharedWrites(() => [
    current.sdk.quoteAdapter.request(params),
    current.sdk.quoteAdapter.request(params),
  ]);
  const newest = quote();
  newest.prepared.executionId = 'newest';
  finishSecond(newest);
  const secondResult = await second;
  assert(secondResult);
  expect(current.sdk.quoteAdapter.isCurrent(secondResult.data)).toBe(true);
  current.sdk.quoteAdapter.onApplied(secondResult.data);
  render();

  finishFirst(quote());
  const firstResult = await first;
  assert(firstResult);
  expect(firstResult.data.request).not.toBe(secondResult.data.request);
  expect(current.sdk.quoteAdapter.isCurrent(firstResult.data)).toBe(false);
  current.sdk.quoteAdapter.onDiscarded(firstResult.data);
  render();
  expect(current.sdk.trade?.prepared.executionId).toBe('newest');
});
it('rejects a pending SDK preparation invalidated before shared writes flush', async () => {
  mount();
  await advance();
  let finish!: (trade: ReturnType<typeof quote>) => void;
  mocks.prepare.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  const pending = withDeferredSharedWrites(() => {
    const result = current.sdk.quoteAdapter.request({
      inputAsset: current.internalSelectedInputAsset,
      outputAsset: current.internalSelectedOutputAsset,
      inputAmount: selection.amount,
      outputAmount: 0,
      lastTypedInput: 'inputAmount',
    });
    current.sdk.invalidate();
    return result;
  });
  finish(quote());
  const result = await pending;
  assert(result);
  expect(current.sdk.quoteAdapter.isCurrent(result.data)).toBe(false);
  current.sdk.quoteAdapter.onApplied(result.data);
  render();
  expect(current.sdk.trade).toBeNull();
  assert('executionId' in result.data);
  await current.sdk.submit(result.data.executionId);
  expect(mocks.execute).not.toHaveBeenCalled();
});
it('invalidates an old account execution even when token IDs and amount are unchanged', async () => {
  mount();
  await advance();
  const old = current.sdk.trade!.prepared.executionId;
  current.SwapNavigation.handleSwapAction();
  render();
  expect(current.configProgress.value).toBe(4);
  mocks.walletId = 'wallet-b';
  render();
  expect(current.configProgress.value).toBe(0);
  expect(current.isQuoteStale.value).toBe(1);
  await current.sdk.submit(old);
  expect(current.sdk.trade).toBeNull();
  expect(mocks.execute).not.toHaveBeenCalled();
});
it('clears a failed quote and retries through the shared interval', async () => {
  mocks.prepare
    .mockResolvedValueOnce(quote())
    .mockRejectedValueOnce(new Error('RPC unavailable'))
    .mockImplementation(async () => quote());
  mount();
  await advance();
  changeAmount('0.002');
  await advance();
  expect(current.sdk.trade).toBeNull();
  expect(current.confirmButtonProps.value.disabled).toBe(true);
  expect(Number(current.SwapInputController.inputValues.value.outputAmount)).toBe(0);
  await advance(12000);
  await advance();
  expect(current.sdk.trade).not.toBeNull();
});
it('requires fresh review after expiry and rejects a stale confirmation', async () => {
  const expired = quote();
  expired.prepared.review.expiresAt = BigInt(Math.floor(Date.now() / 1000)) + 2n;
  mocks.prepare.mockResolvedValueOnce(expired).mockImplementation(async () => quote());
  mount();
  await advance();
  current.SwapNavigation.handleSwapAction();
  render();
  expect(current.configProgress.value).toBe(4);
  await advance(2000);
  expect(current.configProgress.value).toBe(0);
  current.executeSwap();
  expect(mocks.execute).not.toHaveBeenCalled();
});
it('submits once and locks shared navigation and flip while signing', async () => {
  let finish!: () => void;
  mocks.execute.mockImplementation(
    () =>
      new Promise<void>(resolve => {
        finish = resolve;
      })
  );
  mount();
  await advance();
  current.SwapNavigation.handleSwapAction();
  current.SwapNavigation.handleSwapAction();
  current.SwapNavigation.handleSwapAction();
  await advance(0);
  expect(mocks.execute).toHaveBeenCalledTimes(1);
  current.handleFlipAssets();
  current.SwapNavigation.handleInputPress();
  current.SwapNavigation.handleDismissReview();
  render();
  expect(current.configProgress.value).toBe(4);
  expect(current.inputActionsDisabled.value).toBe(true);
  expect(current.internalSelectedInputAsset.value?.uniqueId).toBe(TEST_SWAP_ASSETS['base-eth'].uniqueId);
  finish();
  await advance(0);
});
it('requotes SDK Max during review without submitting the old quote', async () => {
  mount();
  await advance();
  const old = current.sdk.trade!.prepared.executionId;
  current.SwapNavigation.handleSwapAction();
  render();
  expect(current.configProgress.value).toBe(4);
  expect(current.inputActionsDisabled.value).toBe(false);

  let finish!: (trade: ReturnType<typeof quote>) => void;
  mocks.prepare.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  const expectOldQuoteBlocked = async () => {
    expect(current.confirmButtonProps.value).toMatchObject({ disabled: true, type: 'hold' });
    current.SwapNavigation.handleSwapAction();
    await advance(0);
    expect(mocks.execute).not.toHaveBeenCalled();
  };
  current.SwapInputController.setValueToMaxSwappableAmount();
  render();
  await expectOldQuoteBlocked();
  await advance();
  expect(mocks.prepare).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), '10');
  await expectOldQuoteBlocked();

  const next = quote(undefined, undefined, '10');
  next.prepared.executionId = 'max-quote';
  next.prepared.review.output.amount = 30000000n;
  finish(next);
  await advance(0);
  expect(current.configProgress.value).toBe(4);
  expect(current.sdk.trade).toBe(next);
  expect(Number(current.SwapInputController.inputValues.value.outputAmount)).toBe(0.03);
  expect(current.confirmButtonProps.value.disabled).toBe(false);

  await current.sdk.submit(old);
  expect(mocks.execute).not.toHaveBeenCalled();
  current.SwapNavigation.handleSwapAction();
  await advance(0);
  expect(mocks.execute).toHaveBeenCalledExactlyOnceWith(next);
});
it('refreshes an SDK quote during review and stops refreshing once submission starts', async () => {
  mount();
  await advance();
  const old = current.sdk.trade!;
  current.SwapNavigation.handleSwapAction();
  render();

  let finish!: (trade: ReturnType<typeof quote>) => void;
  mocks.prepare.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  await advance(12000);
  expect(mocks.prepare).toHaveBeenCalledTimes(2);
  expect(current.configProgress.value).toBe(4);
  expect(current.sdk.trade).toBe(old);
  expect(current.confirmButtonProps.value).toMatchObject({ disabled: true, type: 'hold' });
  current.SwapNavigation.handleSwapAction();
  await advance(0);
  expect(mocks.execute).not.toHaveBeenCalled();

  const next = quote();
  next.prepared.executionId = 'refreshed';
  next.prepared.review.output.amount = 30000000n;
  finish(next);
  await advance(0);
  expect(current.configProgress.value).toBe(4);
  expect(current.sdk.trade).toBe(next);
  expect(Number(current.SwapInputController.inputValues.value.outputAmount)).toBe(0.03);
  expect(current.confirmButtonProps.value.disabled).toBe(false);
  await current.sdk.submit(old.prepared.executionId);
  expect(mocks.execute).not.toHaveBeenCalled();

  let finishSwap!: () => void;
  mocks.execute.mockImplementation(
    () =>
      new Promise<void>(resolve => {
        finishSwap = resolve;
      })
  );
  current.SwapNavigation.handleSwapAction();
  await advance(0);
  expect(mocks.execute).toHaveBeenCalledExactlyOnceWith(next);
  current.SwapInputController.quoteFetchingInterval.start();
  await advance(13000);
  expect(mocks.prepare).toHaveBeenCalledTimes(2);
  expect(current.sdk.trade).toBe(next);
  finishSwap();
  await advance(0);
});
it('keeps review open but unconfirmable when an SDK refresh fails, then recovers', async () => {
  mount();
  await advance();
  current.SwapNavigation.handleSwapAction();
  render();
  mocks.prepare.mockRejectedValueOnce(new Error('RPC unavailable'));
  await advance(12000);
  expect(current.configProgress.value).toBe(4);
  expect(current.sdk.trade).toBeNull();
  expect(current.confirmButtonProps.value.disabled).toBe(true);
  current.SwapNavigation.handleSwapAction();
  await advance(0);
  expect(mocks.execute).not.toHaveBeenCalled();
  await advance(12000);
  expect(current.configProgress.value).toBe(4);
  expect(current.sdk.trade).not.toBeNull();
  expect(current.confirmButtonProps.value.disabled).toBe(false);
});
it('flips an SDK pair during review and requires a new quote', async () => {
  mocks.holdings[TEST_SWAP_ASSETS['base-eth'].uniqueId].nativePrice = 2000;
  mocks.holdings[TEST_SWAP_ASSETS.sol.uniqueId].nativePrice = 100;
  mount();
  await advance();
  changeAmount('0.002');
  await advance();
  const old = current.sdk.trade!.prepared.executionId;
  current.SwapNavigation.handleSwapAction();
  render();
  let finish!: (trade: ReturnType<typeof quote>) => void;
  mocks.prepare.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  current.handleFlipAssets();
  render();
  await advance();
  expect(current.internalSelectedInputAsset.value?.uniqueId).toBe(TEST_SWAP_ASSETS.sol.uniqueId);
  expect(mocks.prepare).toHaveBeenLastCalledWith(
    expect.objectContaining(TEST_SWAP_ASSETS.sol),
    expect.objectContaining(TEST_SWAP_ASSETS['base-eth']),
    '0.04'
  );
  expect(current.configProgress.value).toBe(4);
  expect(current.sdk.trade).toBeNull();
  expect(current.confirmButtonProps.value).toMatchObject({ disabled: true, type: 'hold' });
  current.SwapNavigation.handleSwapAction();
  await current.sdk.submit(old);
  await advance(0);
  expect(mocks.execute).not.toHaveBeenCalled();

  const next = quote(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS['base-eth'], '0.04');
  next.prepared.executionId = 'flipped';
  finish(next);
  await advance(0);
  expect(current.sdk.trade).toBe(next);
  expect(current.confirmButtonProps.value.disabled).toBe(false);
  current.SwapNavigation.handleSwapAction();
  await advance(0);
  expect(mocks.execute).toHaveBeenCalledExactlyOnceWith(next);
});
it('keeps EVM review open and requotes after a flip', async () => {
  selection.outputAsset = TEST_SWAP_ASSETS['base-usdc'];
  mount();
  await advance();
  current.hasEnoughFundsForGas.value = true;
  current.SwapNavigation.handleSwapAction();
  render();
  const quotes = mocks.evmQuote.mock.calls.length;
  current.handleFlipAssets();
  render();
  expect(current.confirmButtonProps.value.disabled).toBe(true);
  await advance();
  expect(current.internalSelectedInputAsset.value?.uniqueId).toBe(TEST_SWAP_ASSETS['base-usdc'].uniqueId);
  expect(current.configProgress.value).toBe(4);
  expect(mocks.evmQuote.mock.calls.length).toBeGreaterThan(quotes);
});
it.each(['wallet', 'Solana address'] as const)('closes SDK review when the %s changes', async change => {
  mount();
  await advance();
  current.SwapNavigation.handleSwapAction();
  render();
  if (change === 'wallet') mocks.walletId = 'wallet-b';
  else mocks.address = null;
  render();
  expect(current.configProgress.value).toBe(0);
  expect(current.sdk.trade).toBeNull();
});
it('keeps SDK review locked when its quote expires during submission', async () => {
  const expiring = quote();
  expiring.prepared.review.expiresAt = BigInt(Math.floor(Date.now() / 1000)) + 2n;
  mocks.prepare.mockResolvedValueOnce(expiring);
  let finish!: () => void;
  mocks.execute.mockImplementation(
    () =>
      new Promise<void>(resolve => {
        finish = resolve;
      })
  );
  mount();
  await advance();
  current.SwapNavigation.handleSwapAction();
  current.SwapNavigation.handleSwapAction();
  await advance(2000);
  expect(current.isSwapping.value).toBe(true);
  expect(current.configProgress.value).toBe(4);
  expect(current.sdk.trade).toBe(expiring);
  expect(mocks.prepare).toHaveBeenCalledTimes(1);
  finish();
  await advance();
  expect(current.isSwapping.value).toBe(false);
  expect(current.configProgress.value).toBe(0);
  expect(mocks.prepare).toHaveBeenCalledTimes(2);
});
it('cancels SDK quote expiry when returning to an EVM route', async () => {
  const expiring = quote();
  expiring.prepared.review.expiresAt = BigInt(Math.floor(Date.now() / 1000)) + 2n;
  mocks.prepare.mockResolvedValueOnce(expiring);
  mount();
  await advance();
  current.selectListAsset(TEST_SWAP_ASSETS['base-usdc'], true);
  render();
  await advance();
  const evmQuote = current.quote.value;
  current.SwapNavigation.handleSwapAction();
  render();
  await advance(2000);
  expect(current.isSdkRoute).toBe(false);
  expect(current.sdk.trade).toBeNull();
  expect(current.configProgress.value).toBe(4);
  expect(current.quote.value).toBe(evmQuote);
  expect(mocks.prepare).toHaveBeenCalledTimes(1);
});
it('invalidates review when shared search opens, and refreshes after it closes', async () => {
  mount();
  await advance();
  current.SwapNavigation.handleSwapAction();
  render();
  current.SwapNavigation.handleOutputPress();
  render();
  expect(current.sdk.trade).toBeNull();
  current.SwapNavigation.handleExitSearch();
  render();
  await advance();
  expect(current.sdk.trade).not.toBeNull();
});
it('keeps a delayed quote from an abandoned screen out of the accepted execution', async () => {
  let finish!: (q: ReturnType<typeof quote>) => void;
  mocks.prepare.mockImplementation(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  mount();
  await advance();
  hooks.slots.forEach(s => s.cleanup?.());
  finish(quote());
  await vi.advanceTimersByTimeAsync(0);
  expect(current.sdk.trade).toBeNull();
  expect(mocks.execute).not.toHaveBeenCalled();
});
it('shares fiat-preserving flip behavior and changes the authoritative pair only once', async () => {
  mocks.holdings[TEST_SWAP_ASSETS['base-eth'].uniqueId].nativePrice = 2000;
  mocks.holdings[TEST_SWAP_ASSETS.sol.uniqueId].nativePrice = 100;
  mount();
  await advance();
  changeAmount('0.002');
  await advance();
  current.handleFlipAssets();
  render();
  await advance();
  expect(current.internalSelectedInputAsset.value?.uniqueId).toBe(TEST_SWAP_ASSETS.sol.uniqueId);
  expect(swapsStore.getState().inputAsset?.uniqueId).toBe(TEST_SWAP_ASSETS.sol.uniqueId);
  expect(swapsStore.getState().outputAsset?.uniqueId).toBe(TEST_SWAP_ASSETS['base-eth'].uniqueId);
  expect(Number(current.SwapInputController.inputValues.value.inputAmount)).toBe(0.04);
});
it('keeps SDK slider inputs in whole token units and disables exact-output and degen mode only there', async () => {
  selection.inputAsset = TEST_SWAP_ASSETS.bonk;
  selection.amount = '0.00123';
  mocks.holdings[TEST_SWAP_ASSETS.bonk.uniqueId].balance.amount = '1.00001';
  swapsStore.setState({ degenMode: true });
  mount();
  await advance();
  current.SwapInputController.inputMethod.value = 'slider';
  current.sliderXPosition.value = 50;
  render();
  current.SwapInputController.onChangedPercentage(0.5);
  await advance();
  expect(current.SwapSettings.degenMode.value).toBe(false);
  expect(current.outputQuotesAreDisabled.value).toBe(true);
  expect(mocks.prepare).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), '0.5');
});
it('waits for missing output selection and preserves the original shared picker progression', async () => {
  selection.outputAsset = null;
  selection.amount = '1';
  mount();
  await advance();
  expect(current.outputProgress.value).toBe(1);
  expect(mocks.prepare).not.toHaveBeenCalled();
  current.selectListAsset(TEST_SWAP_ASSETS.sol, true);
  render();
  await advance();
  expect(current.outputProgress.value).toBe(0);
  expect(mocks.prepare).toHaveBeenCalled();
});

vi.mock('@/state/assets/userAssets', () => ({ userAssetsActions: { getUserAsset: () => undefined } }));

it('clears unsupported selections when the Solana account gate closes', async () => {
  mount();
  await advance();
  mocks.address = null;
  render();
  expect(current.internalSelectedOutputAsset.value).toBeNull();
  expect(current.sdk.trade).toBeNull();
  expect(current.isSdkRoute).toBe(false);
});
it('requires a new review after dismissing SDK review and keeps degen preferences for EVM', async () => {
  swapsStore.setState({ degenMode: true });
  mount();
  await advance();
  expect(current.SwapSettings.degenMode.value).toBe(false);
  current.SwapNavigation.handleSwapAction();
  render();
  current.SwapNavigation.handleDismissReview();
  render();
  expect(current.sdk.trade).toBeNull();
  current.executeSwap();
  expect(mocks.execute).not.toHaveBeenCalled();
  await advance();
  expect(current.sdk.trade).not.toBeNull();
  expect(current.configProgress.value).toBe(0);
  current.selectListAsset(TEST_SWAP_ASSETS['base-usdc'], true);
  render();
  expect(current.SwapSettings.degenMode.value).toBe(true);
});

it('prices an unowned EVM output from the current quote while the derived quote is stale', async () => {
  selection.outputAsset = TEST_SWAP_ASSETS['base-usdc'];
  delete mocks.holdings[selection.outputAsset.uniqueId];
  mocks.evmQuote.mockResolvedValue({
    sellAmount: '1000000000000000',
    buyAmount: '1000000',
    buyAmountMinusFees: '1000000',
    swapType: 'swap',
    buyTokenAsset: { price: { value: 1 } },
  });
  mocks.quotePrice.mockImplementation((_asset, quote, side) => {
    const data = quote.value;
    return data && !('error' in data) && side === 'output' ? (data.buyTokenAsset?.price.value ?? null) : null;
  });
  mount();
  await advance();

  // Reanimated's derived EVM quote can lag behind the shared quote used by the input controller.
  const staleQuote = vi.spyOn(current.quote, 'value', 'get').mockReturnValue(null);
  expect(current.SwapInputController.outputNativePrice.value).toBe(1);
  staleQuote.mockRestore();
});

it('keeps the selected EVM asset when falling back between buy/sell quote prices', async () => {
  selection.outputAsset = TEST_SWAP_ASSETS['base-usdc'];
  mount();
  await advance();
  mocks.quotePrice.mockClear();
  expect(current.SwapInputController.outputNativePrice.value).toBe(0);
  const calls = mocks.quotePrice.mock.calls as unknown as [{ value: SelectedSwapAsset }, unknown, string][];
  expect(calls.map(([asset, , side]) => [asset.value.uniqueId, side])).toEqual([
    [TEST_SWAP_ASSETS['base-usdc'].uniqueId, 'output'],
    [TEST_SWAP_ASSETS['base-usdc'].uniqueId, 'input'],
  ]);
});

it.each([
  ['USD', 1],
  ['KRW', 1400],
] as const)('prices an unowned SDK output in %s from the relay valuation', async (currency, rate) => {
  mocks.currency = currency;
  mocks.conversionRate = rate;
  selection.inputAsset = TEST_SWAP_ASSETS['base-usdc'];
  selection.outputAsset = TEST_SWAP_ASSETS.usdc;
  selection.amount = '1.461';
  delete mocks.holdings[selection.outputAsset.uniqueId];
  mocks.prepare.mockImplementation(async () => {
    const next = quote();
    return {
      ...next,
      prepared: {
        ...next.prepared,
        review: { ...next.prepared.review, output: { ...next.prepared.review.output, amount: 1461000n, amountUsd: 1.460693 } },
      },
    };
  });
  mount();
  await advance();
  expect(Number(current.SwapInputController.inputValues.value.outputAmount)).toBe(1.461);
  expect(Number(current.SwapInputController.inputValues.value.outputNativeValue)).toBeCloseTo(1.460693 * rate, 6);
  expect(current.SwapInputController.outputNativePrice.value).toBeCloseTo((1.460693 / 1.461) * rate, 8);
  expect(mocks.fetchConversion).toHaveBeenCalledWith({ toCurrency: currency });

  // An old quote must never value the newly selected mint.
  current.selectListAsset(TEST_SWAP_ASSETS.bonk, true);
  render();
  expect(current.SwapInputController.outputNativePrice.value).toBe(0);
});

it.each(['valuation', 'conversion'] as const)('keeps the holding-price fallback when SDK %s is unavailable', async missing => {
  selection.outputAsset = TEST_SWAP_ASSETS.usdc;
  mocks.holdings[selection.outputAsset.uniqueId].nativePrice = 0.97;
  if (missing === 'conversion') {
    mocks.currency = 'KRW';
    mocks.conversionRate = null;
    mocks.prepare.mockImplementation(async () => {
      const next = quote();
      return {
        ...next,
        prepared: { ...next.prepared, review: { ...next.prepared.review, output: { ...next.prepared.review.output, amountUsd: 20 } } },
      };
    });
  }
  mount();
  await advance();
  expect(current.SwapInputController.outputNativePrice.value).toBe(0.97);
  expect(Number(current.SwapInputController.inputValues.value.outputNativeValue)).toBeCloseTo(19.4);
  expect(current.sdk.trade).not.toBeNull();
});

it('retains the selected-currency cached rate after a failed conversion refresh', async () => {
  mocks.currency = 'KRW';
  mocks.conversionRate = 1400;
  mocks.fetchConversion.mockResolvedValue(null);
  selection.outputAsset = TEST_SWAP_ASSETS.usdc;
  delete mocks.holdings[selection.outputAsset.uniqueId];
  mocks.prepare.mockImplementation(async () => {
    const next = quote();
    return {
      ...next,
      prepared: { ...next.prepared, review: { ...next.prepared.review, output: { ...next.prepared.review.output, amountUsd: 19.99 } } },
    };
  });
  mount();
  await advance();
  expect(Number(current.SwapInputController.inputValues.value.outputNativeValue)).toBeCloseTo(27986);
  expect(current.SwapInputController.outputNativePrice.value).toBeCloseTo(1399.3);
});

describe('unsponsored SDK swaps', () => {
  function walletPaid(input: SwapTokenListAsset, networkFee: bigint, hasEnoughFundsForGas = true) {
    const next = { ...quote(input), networkFee, hasEnoughFundsForGas, requestedGasless: false };
    next.prepared.executionId = `wallet-paid-${networkFee}`;
    Object.assign(next.prepared.review, { gasless: false, sponsorship: 'none' });
    return next;
  }
  const FEE = 10_000_000_000_000_000n; // 0.01 ETH

  it('blocks a swap the wallet cannot pay gas for with the existing label', async () => {
    selection.inputAsset = TEST_SWAP_ASSETS['base-usdc'];
    mocks.prepare.mockImplementation(async () => walletPaid(TEST_SWAP_ASSETS['base-usdc'], FEE, false));
    mount();
    await advance();
    expect(current.confirmButtonProps.value).toMatchObject({ label: 'Insufficient ETH', disabled: true });
    current.SwapNavigation.handleSwapAction();
    current.SwapNavigation.handleSwapAction();
    await advance(0);
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  it('holds gas back from native ETH Max, and only moves it when the fee changes a lot', async () => {
    selection.inputAsset = TEST_SWAP_ASSETS['mainnet-eth'];
    mocks.prepare.mockImplementation(async () => walletPaid(TEST_SWAP_ASSETS['mainnet-eth'], FEE));
    mount();
    await advance();
    expect(current.internalSelectedInputAsset.value).toMatchObject({ balance: { amount: '10' }, maxSwappableAmount: '9.985' });
    current.SwapInputController.setValueToMaxSwappableAmount();
    render();
    await advance();
    expect(mocks.prepare).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), '9.985');

    mocks.prepare.mockImplementation(async () => walletPaid(TEST_SWAP_ASSETS['mainnet-eth'], (FEE * 14n) / 10n));
    await advance(12000);
    expect(current.internalSelectedInputAsset.value?.maxSwappableAmount).toBe('9.985');

    mocks.prepare.mockImplementation(async () => walletPaid(TEST_SWAP_ASSETS['mainnet-eth'], FEE * 2n));
    await advance(12000);
    await advance();
    expect(current.internalSelectedInputAsset.value?.maxSwappableAmount).toBe('9.97');
    expect(mocks.prepare).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), '9.97');
  });

  it('drops the gas reserve once gas is no longer paid by the wallet', async () => {
    selection.inputAsset = TEST_SWAP_ASSETS['mainnet-eth'];
    mocks.prepare.mockImplementation(async () => walletPaid(TEST_SWAP_ASSETS['mainnet-eth'], FEE));
    mount();
    await advance();
    expect(current.internalSelectedInputAsset.value?.maxSwappableAmount).toBe('9.985');
    mocks.prepare.mockImplementation(async () => quote());
    await advance(12000);
    expect(current.internalSelectedInputAsset.value?.maxSwappableAmount).toBe('10');
  });

  it('leaves the full balance swappable when gas is paid in another token', async () => {
    selection.inputAsset = TEST_SWAP_ASSETS['base-usdc'];
    mocks.prepare.mockImplementation(async () => walletPaid(TEST_SWAP_ASSETS['base-usdc'], FEE));
    mount();
    await advance();
    expect(current.internalSelectedInputAsset.value?.maxSwappableAmount).toBe('10');
  });

  it('holds account rent and the minimum balance back from SOL Max, and only lowers Max when a route needs more', async () => {
    selection.inputAsset = TEST_SWAP_ASSETS.sol;
    selection.outputAsset = TEST_SWAP_ASSETS['base-eth'];
    const refresh = (accountReserve: bigint) =>
      mocks.prepare.mockImplementation(async () => ({ ...walletPaid(TEST_SWAP_ASSETS.sol, 10_000n), accountReserve }));
    refresh(329_600n);
    mount();
    await advance();
    // 10 SOL - 1.5 x 0.00001 SOL fee - 0.0003296 SOL
    expect(current.internalSelectedInputAsset.value?.maxSwappableAmount).toBe('9.9996554');
    refresh(1_084_075n);
    await advance(12000);
    expect(current.internalSelectedInputAsset.value?.maxSwappableAmount).toBe('9.998900925');
    refresh(329_600n);
    await advance(12000);
    expect(current.internalSelectedInputAsset.value?.maxSwappableAmount).toBe('9.998900925');
  });

  it('does not submit a quote with a new payer before the review shows it', async () => {
    mount();
    await advance();
    current.SwapNavigation.handleSwapAction();
    render();
    const next = walletPaid(TEST_SWAP_ASSETS['base-eth'], FEE);
    next.prepared.executionId = 'payer-not-shown-yet';
    mocks.prepare.mockImplementation(async () => next);
    // The quote refreshes and the UI thread keeps going, but React has not rendered the new quote.
    await vi.advanceTimersByTimeAsync(12400);
    expect(current.sdk.trade?.prepared.review.gasless).toBe(true);
    expect(current.confirmButtonProps.value.disabled).toBe(false);
    current.SwapNavigation.handleSwapAction();
    await advance(0);
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(current.configProgress.value).toBe(0);
  });

  it('closes the review when a refresh changes who pays, and accepts a confirmation of the new quote', async () => {
    mount();
    await advance();
    current.SwapNavigation.handleSwapAction();
    render();
    expect(current.configProgress.value).toBe(4);
    const next = walletPaid(TEST_SWAP_ASSETS['base-eth'], FEE);
    next.prepared.executionId = 'wallet-paid';
    mocks.prepare.mockImplementation(async () => next);
    await advance(12000);
    expect(current.configProgress.value).toBe(0);
    await advance();
    expect(current.configProgress.value).toBe(0);
    expect(mocks.execute).not.toHaveBeenCalled();

    current.SwapNavigation.handleSwapAction();
    current.SwapNavigation.handleSwapAction();
    await advance(0);
    expect(mocks.execute).toHaveBeenCalledExactlyOnceWith(next);
  });

  it('keeps the review open when only the sponsorship of a gasless swap changes', async () => {
    mount();
    await advance();
    current.SwapNavigation.handleSwapAction();
    render();
    const partial = quote();
    partial.prepared.executionId = 'partial';
    partial.prepared.review.sponsorship = 'partial';
    mocks.prepare.mockImplementation(async () => partial);
    await advance(12000);
    expect(current.sdk.trade?.prepared.executionId).toBe('partial');
    expect(current.configProgress.value).toBe(4);
  });

  it('shows a changed fee without closing the review when the payer stays the same', async () => {
    selection.inputAsset = TEST_SWAP_ASSETS['mainnet-eth'];
    mocks.prepare.mockImplementation(async () => walletPaid(TEST_SWAP_ASSETS['mainnet-eth'], FEE));
    mount();
    await advance();
    current.SwapNavigation.handleSwapAction();
    render();
    const old = current.sdk.trade!.prepared.executionId;
    mocks.prepare.mockImplementation(async () => walletPaid(TEST_SWAP_ASSETS['mainnet-eth'], FEE + 1n));
    await advance(12000);
    expect(current.configProgress.value).toBe(4);
    expect(current.sdk.trade?.networkFee).toBe(FEE + 1n);
    await current.sdk.submit(old);
    expect(mocks.execute).not.toHaveBeenCalled();
  });
});

describe('SDK swaps share the EVM behavior', () => {
  it('converts a flipped amount once, in the new input token', async () => {
    derived.lags = true;
    mocks.holdings[TEST_SWAP_ASSETS['base-eth'].uniqueId].nativePrice = 2000;
    mocks.holdings[TEST_SWAP_ASSETS.sol.uniqueId].nativePrice = 100;
    mount();
    await advance();
    changeAmount('0.002');
    await advance();
    current.handleFlipAssets();
    expect(Number(current.SwapInputController.inputValues.value.inputAmount)).toBe(0.04);
    expect(Number(current.SwapInputController.inputValues.value.inputNativeValue)).toBe(4);
    render();
    await advance();
    current.handleFlipAssets();
    expect(Number(current.SwapInputController.inputValues.value.inputAmount)).toBe(0.002);
    expect(Number(current.SwapInputController.inputValues.value.inputNativeValue)).toBe(4);
  });

  it('quotes the selected EVM pair before the derived assets catch up', async () => {
    derived.lags = true;
    selection.outputAsset = TEST_SWAP_ASSETS.sol;
    mount();
    await advance();
    current.internalSelectedOutputAsset.value = selected(TEST_SWAP_ASSETS['base-usdc']);
    const quotes = mocks.prepare.mock.calls.length;
    current.SwapInputController.fetchQuote();
    expect(mocks.evmQuote).toHaveBeenLastCalledWith(
      expect.objectContaining({
        inputAsset: expect.objectContaining({ uniqueId: TEST_SWAP_ASSETS['base-eth'].uniqueId }),
        outputAsset: expect.objectContaining({ uniqueId: TEST_SWAP_ASSETS['base-usdc'].uniqueId }),
      })
    );
    expect(mocks.prepare).toHaveBeenCalledTimes(quotes);
  });

  it('follows the default slippage of the input chain through Solana, unless the user changed it', () => {
    mocks.defaultSlippage.mockImplementation(chainId => ({ 1: '1', 8453: '0.5' })[chainId] ?? '2');
    selection.outputAsset = TEST_SWAP_ASSETS['base-usdc'];
    mount();
    const slippageAfterSelecting = (asset: SwapTokenListAsset) => {
      current.selectListAsset(asset, false);
      render();
      return swapsStore.getState().slippage;
    };
    expect(slippageAfterSelecting(TEST_SWAP_ASSETS.bonk)).toBe('2');
    expect(slippageAfterSelecting(TEST_SWAP_ASSETS['mainnet-eth'])).toBe('1');
    current.SwapSettings.slippage.value = '3';
    slippageAfterSelecting(TEST_SWAP_ASSETS.bonk);
    expect(current.SwapSettings.slippage.value).toBe('3');
  });

  it.each([
    { name: 'a severe loss', inputPrice: 2000, amountUsd: 1, warning: 'severe' },
    { name: 'a high loss', inputPrice: 2000, amountUsd: 1.86, warning: 'high' },
    { name: 'a fair price', inputPrice: 2000, amountUsd: 1.99, warning: 'none' },
    { name: 'an unknown price', inputPrice: undefined, amountUsd: 1.99, warning: 'unknown' },
  ])('warns about $name', async ({ inputPrice, amountUsd, warning }) => {
    mocks.holdings[TEST_SWAP_ASSETS['base-eth'].uniqueId].nativePrice = inputPrice;
    const next = quote();
    Object.assign(next.prepared.review.output, { amountUsd });
    mocks.prepare.mockImplementation(async () => next);
    mount();
    await advance();
    expect(current.SwapWarning.swapWarning.value.type).toBe(warning);
    current.selectListAsset(TEST_SWAP_ASSETS.usdc, true);
    render();
    expect(current.SwapWarning.swapWarning.value.type).toBe('none');
  });

  it('says when no quote is available and keeps retrying', async () => {
    mocks.prepare.mockRejectedValue(new Error('No route'));
    mount();
    await advance();
    expect(current.SwapWarning.swapWarning.value.type).toBe(SwapWarningType.no_quote_available);
    mocks.prepare.mockImplementation(async () => quote());
    await advance(12000);
    expect(current.sdk.trade).not.toBeNull();
  });

  it.each([
    { previousRoute: 'WalletScreen', dismissed: 'goBack' },
    { previousRoute: Routes.EXPANDED_ASSET_SHEET_V2, dismissed: 'wallet' },
  ])('tracks a submission and leaves for $dismissed when opened from $previousRoute', async ({ previousRoute, dismissed }) => {
    mocks.previousRoute = previousRoute;
    mocks.execute.mockImplementation(async () => {
      mocks.queued = { status: 'pending' };
    });
    mount();
    await advance();
    current.SwapNavigation.handleSwapAction();
    current.SwapNavigation.handleSwapAction();
    await advance(0);
    expect(mocks.navigate).toHaveBeenCalledTimes(dismissed === 'goBack' ? 1 : 0);
    expect(mocks.handleAction.mock.calls).toEqual(dismissed === 'wallet' ? [[Routes.WALLET_SCREEN]] : []);
    expect(mocks.track).toHaveBeenLastCalledWith(
      'swaps.submitted',
      expect.objectContaining({
        type: 'crosschainSwap',
        inputAssetChainId: 8453,
        outputAssetChainId: SOLANA_CHAIN_ID,
        inputAssetAmount: 1e15,
        degenMode: false,
        errorMessage: null,
      })
    );
  });

  it('tracks a failed swap and stays on the screen', async () => {
    mocks.execute.mockRejectedValue(new Error('Relay refused'));
    mount();
    await advance();
    current.SwapNavigation.handleSwapAction();
    current.SwapNavigation.handleSwapAction();
    await advance(0);
    expect(mocks.track).toHaveBeenCalledWith('swaps.failed', expect.objectContaining({ errorMessage: 'Relay refused' }));
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});
