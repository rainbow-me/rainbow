import React from 'react';

import { beforeEach, expect, it, vi } from 'vitest';

import { useWillExecuteDelegation } from '@/features/delegation/utils/willDelegate';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { ReviewPanel } from './ReviewPanel';
import { SdkSwapGasFee } from './SdkSwapGasFee';
import { SwapBottomPanel } from './SwapBottomPanel';

type Element = React.ReactElement<Record<string, any>>;
const state = vi.hoisted(() => ({
  sdk: false,
  chainId: 8453,
  evmWillDelegate: false,
  hardware: false,
  price: undefined as number | undefined,
  trade: null as null | {
    sourceChain?: 'evm' | 'solana';
    willDelegate?: boolean;
    networkFeeLamports: bigint;
    prepared: { review: { gasless: boolean; sponsorship: string } };
  },
  fetching: { value: false },
  stale: { value: 0 },
  progress: { value: 0 },
  button: { value: { label: 'Review', type: 'tap', disabled: false, icon: 'review' } },
  action: vi.fn(),
  navigate: vi.fn(),
  stop: vi.fn(),
  start: vi.fn(),
  format: vi.fn((n: string) => `$${n}`),
}));
vi.mock('react', async original => ({
  ...(await original<typeof import('react')>()),
  useCallback: (fn: unknown) => fn,
  memo: (fn: unknown) => fn,
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, StyleSheet: { create: (s: unknown) => s } }));
vi.mock('react-native-reanimated', () => ({
  useSharedValue: (value: unknown) => ({ value }),
  useDerivedValue: (fn: () => unknown) => ({
    get value() {
      return fn();
    },
  }),
  runOnJS: (fn: unknown) => fn,
  withSpring: (n: number) => n,
  withTiming: (n: number) => n,
  Easing: { sin: 0, inOut: (x: unknown) => x },
}));
vi.mock('react-native-turbo-haptics', () => ({ triggerHaptics: vi.fn() }));
vi.mock('../providers/swap-context', () => ({
  useSwapContext: () => ({
    isSdkRoute: state.sdk,
    sdk: { trade: state.trade },
    isFetching: state.fetching,
    isQuoteStale: state.stale,
    SwapNavigation: { handleSwapAction: state.action },
    configProgress: state.progress,
    confirmButtonProps: state.button,
    confirmButtonIconStyle: {},
    internalSelectedOutputAsset: { value: null },
    quoteFetchingInterval: { start: state.start, stop: state.stop },
  }),
}));
vi.mock('@/components/animations/animationConfigs', () => ({ SPRING_CONFIGS: {} }));
vi.mock('@/design-system', () => ({ Box: 'Box', Text: 'Text', Inline: 'Inline', globalColors: { darkGrey: 'black' } }));
vi.mock('@/design-system/utils/opacity', () => ({ opacity: () => 'black' }));
vi.mock('@/features/config/hooks/experimentalHooks', () => ({ useExperimentalFlag: () => true }));
vi.mock('@/features/config/stores/remoteConfig', () => ({ useRemoteConfig: () => ({ rnbw_rewards_enabled: true }) }));
vi.mock('@/features/delegation/utils/willDelegate', () => ({ useWillExecuteDelegation: vi.fn(() => state.evmWillDelegate) }));
vi.mock('@/helpers/utilities', () => ({ convertRawAmountToDecimalFormat: vi.fn(), truncateToDecimalsWithThreshold: vi.fn() }));
vi.mock('@/languages', async () => ({ t: (key: string) => key, l: (await import('@/languages/en_US.json')).default.translation }));
vi.mock('@/logger', () => ({ logger: { error: vi.fn() }, RainbowError: Error }));
vi.mock('@/navigation/Navigation', () => ({ useNavigation: () => ({ navigate: state.navigate }) }));
vi.mock('@/state/swaps/swapsStore', () => ({
  useSwapsStore: (select: (s: unknown) => unknown) =>
    select({ rewardsEstimate: { eligible: true }, inputAsset: { chainId: state.chainId } }),
}));
vi.mock('@/state/wallets/walletsStore', () => ({ getIsHardwareWallet: () => state.hardware, useAccountAddress: () => '0x123' }));
vi.mock('@/styles/constants', () => ({ THICK_BORDER_WIDTH: 1 }));
vi.mock('./GasButton', () => ({ GasButton: 'GasButton', GasFeeRow: 'GasFeeRow', SelectedGasView: 'SelectedGasView' }));
vi.mock('./GasPanel', () => ({ GasPanel: 'GasPanel' }));
vi.mock('./ReviewPanel', () => ({ ReviewPanel: 'ReviewPanel' }));
vi.mock('./SettingsPanel', () => ({ SettingsPanel: 'SettingsPanel' }));
vi.mock('./SwapActionButton', () => ({ SwapActionButton: 'SwapActionButton' }));
vi.mock('./SwapBottomPanelFrame', () => ({ SwapActionRow: 'SwapActionRow', SwapBottomPanelFrame: 'SwapBottomPanelFrame' }));
vi.mock('@/features/currency/utils/nativeDisplay', () => ({ convertAmountToNativeDisplayWorklet: state.format }));
vi.mock('@/hooks/reanimated/useSharedValueState', () => ({ useSharedValueState: (v: { value: unknown }) => v.value }));
vi.mock('@/resources/assets/assetBalance', () => ({ useAssetBalance: () => ({ nativePrice: state.price }) }));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({ userAssetsStoreManager: () => 'USD' }));

function find(node: unknown, type: unknown): Element | undefined {
  if (Array.isArray(node)) return node.map(n => find(n, type)).find(Boolean);
  if (!React.isValidElement(node)) return undefined;
  const element = node as Element;
  return element.type === type ? element : (find(element.props.children, type) ?? find(element.props.fee, type));
}
function required(node: unknown, type: unknown) {
  const result = find(node, type);
  if (!result) throw new Error(`Missing ${String(type)}`);
  return result;
}
beforeEach(() => {
  vi.clearAllMocks();
  state.sdk = false;
  state.chainId = 8453;
  state.evmWillDelegate = false;
  state.hardware = false;
  state.price = undefined;
  state.trade = null;
  state.fetching.value = false;
  state.stale.value = 0;
  state.progress.value = 0;
  state.button.value = { label: 'Review', type: 'tap', disabled: false, icon: 'review' };
});
it.each([false, true])('uses the same review and 400ms hold controls with SDK=%s', sdk => {
  state.sdk = sdk;
  const tree = SwapBottomPanel();
  const button = required(tree, 'SwapActionButton');
  expect(find(tree, ReviewPanel)).toBeDefined();
  expect(button.props.longPressDuration).toBe(400);
  button.props.onPressWorklet();
  expect(state.action).toHaveBeenCalledTimes(1);
  state.progress.value = 4;
  state.button.value.type = 'hold';
  button.props.onPressWorklet();
  expect(state.action).toHaveBeenCalledTimes(1);
  button.props.onPressStartWorklet();
  expect(state.stop).toHaveBeenCalledOnce();
  button.props.onLongPressWorklet();
  expect(state.action).toHaveBeenCalledTimes(2);
  button.props.onLongPressEndWorklet(false);
  expect(state.start).toHaveBeenCalledOnce();
});
it('only mounts gas/settings/rewards for the existing EVM flow', () => {
  state.button.value.type = 'hold';
  let tree = SwapBottomPanel();
  expect(find(tree, 'GasPanel')).toBeDefined();
  expect(find(tree, 'SettingsPanel')).toBeDefined();
  expect(required(tree, 'SwapActionButton').props.subtitle).toBeDefined();
  state.sdk = true;
  tree = SwapBottomPanel();
  expect(find(tree, 'GasPanel')).toBeUndefined();
  expect(find(tree, 'SettingsPanel')).toBeUndefined();
  expect(find(tree, SdkSwapGasFee)).toBeDefined();
  expect(required(tree, 'SwapActionButton').props.subtitle).toBeUndefined();
});
it('preserves the hardware-wallet connection step for EVM', () => {
  state.hardware = true;
  state.progress.value = 4;
  state.button.value.type = 'hold';
  required(SwapBottomPanel(), 'SwapActionButton').props.onLongPressWorklet();
  expect(state.navigate).toHaveBeenCalledWith(expect.anything(), { submit: state.action });
  expect(state.action).not.toHaveBeenCalled();
});
it.each([undefined, 0, 100])('shows the actual SDK network fee with SOL price=%s', price => {
  state.price = price;
  state.trade = { networkFeeLamports: 15000n, prepared: { review: { gasless: false, sponsorship: 'full' } } };
  const fee = required(SdkSwapGasFee({ review: true }), 'Inline').props.children[1];
  expect(fee.props.children).toBe(price ? '$0.0015' : '0.000015 SOL');
});
it('does not invent pre-sponsorship gas and displays zero only for an actual zero fee', () => {
  state.trade = { networkFeeLamports: 0n, prepared: { review: { gasless: true, sponsorship: 'full' } } };
  const bottom = SdkSwapGasFee({});
  expect(find(bottom, 'SelectedGasView')).toBeDefined();
  expect(required(bottom, 'GasFeeRow').props.children.props.children).toBe('--');
  expect(required(SdkSwapGasFee({ review: true }), 'Inline').props.children[1].props.children).toBe('$0');
});
it.each(['missing', 'fetching', 'stale'])('shows an unknown fee while %s', phase => {
  if (phase !== 'missing') state.trade = { networkFeeLamports: 0n, prepared: { review: { gasless: true, sponsorship: 'full' } } };
  state.fetching.value = phase === 'fetching';
  state.stale.value = phase === 'stale' ? 1 : 0;
  expect(required(SdkSwapGasFee({ review: true }), 'Inline').props.children[1].props.children).toBe('--');
});

function renderedText(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(renderedText);
  if (!React.isValidElement(node)) return [];
  const element = node as Element;
  if (typeof element.type === 'function') return renderedText((element.type as (props: Element['props']) => unknown)(element.props));
  return renderedText(element.props.children);
}

it('uses the existing activation wording and EVM decision for ordinary swaps', () => {
  expect(renderedText(SwapBottomPanel())).not.toContain('Includes Smart Wallet activation');
  state.evmWillDelegate = true;
  expect(renderedText(SwapBottomPanel())).toContain('Includes Smart Wallet activation');
  expect(useWillExecuteDelegation).toHaveBeenLastCalledWith('0x123', 8453);
});

it('follows the prepared SDK activation decision across EVM/Solana input changes', () => {
  state.sdk = true;
  expect(renderedText(SwapBottomPanel())).not.toContain('Includes Smart Wallet activation');
  state.trade = {
    sourceChain: 'evm',
    willDelegate: true,
    networkFeeLamports: 0n,
    prepared: { review: { gasless: true, sponsorship: 'full' } },
  };
  expect(renderedText(SwapBottomPanel())).toContain('Includes Smart Wallet activation');
  state.chainId = SOLANA_CHAIN_ID;
  expect(renderedText(SwapBottomPanel())).not.toContain('Includes Smart Wallet activation');
  state.trade.sourceChain = 'solana';
  state.chainId = 8453;
  expect(renderedText(SwapBottomPanel())).not.toContain('Includes Smart Wallet activation');
  state.trade.sourceChain = 'evm';
  state.trade.willDelegate = false;
  expect(renderedText(SwapBottomPanel())).not.toContain('Includes Smart Wallet activation');
  expect(useWillExecuteDelegation).not.toHaveBeenCalled();
});

it.each(['fetching', 'stale'])('hides SDK activation for a %s quote', phase => {
  state.sdk = true;
  state.trade = {
    sourceChain: 'evm',
    willDelegate: true,
    networkFeeLamports: 0n,
    prepared: { review: { gasless: true, sponsorship: 'full' } },
  };
  state.fetching.value = phase === 'fetching';
  state.stale.value = phase === 'stale' ? 1 : 0;
  expect(renderedText(SwapBottomPanel())).not.toContain('Includes Smart Wallet activation');
});
