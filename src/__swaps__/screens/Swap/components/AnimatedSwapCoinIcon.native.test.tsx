import React, { act } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AnimatedSwapCoinIcon } from './AnimatedSwapCoinIcon';

type Asset = { uniqueId: string; icon_url?: string; shadowColor: { light: string } };
type ImageProps = { animatedProps: { source: { url: string } }; onError: () => void; onSuccess: () => void };
const state = vi.hoisted(() => ({
  input: { value: null as Asset | null },
  output: { value: null as Asset | null },
  reactions: new Set<() => void>(),
  jsQueue: [] as (() => void)[],
  inWorklet: false,
  image: vi.fn<(props: ImageProps) => null>(() => null),
  proxy: vi.fn((url: string, size: number) => {
    if (state.inWorklet) throw new Error('Image proxy must run on JS');
    return url ? `https://rainbow.imgix.net/${encodeURIComponent(url)}?w=${size}` : undefined;
  }),
}));

vi.mock('react-native-reanimated', async () => {
  const { useEffect, useRef } = await vi.importActual<typeof import('react')>('react');
  function worklet<T>(fn: () => T): T {
    const previous = state.inWorklet;
    state.inWorklet = true;
    try {
      return fn();
    } finally {
      state.inWorklet = previous;
    }
  }
  return {
    default: { View: ({ children }: React.PropsWithChildren) => children },
    useSharedValue: <T,>(value: T) => useRef({ value }).current,
    useDerivedValue: <T,>(read: () => T) => ({
      get value() {
        return worklet(read);
      },
    }),
    useAnimatedProps: (read: () => ImageProps['animatedProps']) => ({
      get source() {
        return worklet(read).source;
      },
    }),
    useAnimatedStyle: (read: () => unknown) => worklet(read),
    withTiming: (value: number) => value,
    runOnJS:
      (fn: (...args: unknown[]) => void) =>
      (...args: unknown[]) =>
        state.jsQueue.push(() => fn(...args)),
    useAnimatedReaction: (read: () => unknown, effect: (value: unknown) => void) => {
      useEffect(() => {
        let previous: unknown;
        const reaction = () => {
          const value = worklet(read);
          if (!Object.is(value, previous)) {
            previous = value;
            worklet(() => effect(value));
          }
        };
        state.reactions.add(reaction);
        reaction();
        return () => {
          state.reactions.delete(reaction);
        };
      });
    },
  };
});
vi.mock('../providers/swap-context', () => ({
  useSwapContext: () => ({ internalSelectedInputAsset: state.input, internalSelectedOutputAsset: state.output }),
}));
vi.mock('@/components/AnimatedComponents/AnimatedFasterImage', () => ({ AnimatedFasterImage: (props: ImageProps) => state.image(props) }));
vi.mock('@/components/images/ImgixImage', () => ({ DEFAULT_FASTER_IMAGE_CONFIG: {} }));
vi.mock('@/handlers/imgix', () => ({ getSizedImageUrl: (url: string, size: number) => state.proxy(url, size) }));
vi.mock('@/design-system', () => ({
  Box: () => null,
  globalColors: { white100: '#fff' },
  useColorMode: () => ({ isDarkMode: false }),
}));
vi.mock('@/theme/ThemeContext', () => ({ useTheme: () => ({ colors: { shadow: '#000' } }) }));
vi.mock('@/styles', () => ({ borders: { buildCircleAsObject: () => ({}) } }));
vi.mock('@/utils/deviceUtils', () => ({ PIXEL_RATIO: 3 }));
vi.mock('@/__swaps__/utils/swaps', () => ({ getColorValueForThemeWorklet: (color: string) => color }));
vi.mock('./AnimatedChainImage', () => ({ AnimatedChainImage: () => null }));
vi.mock('./SwapCoinIconTextFallback', () => ({ SwapCoinIconTextFallback: () => null }));
vi.mock('../constants', () => ({ fadeConfig: {} }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const { register } = await vi.importActual<
  typeof import('react-native/types_generated/Libraries/Renderer/shims/ReactNativeViewConfigRegistry')
>('react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry');
register('RCTView', () => ({ uiViewClassName: 'RCTView', validAttributes: {} }));

const evm = asset('eth_1', 'https://rainbowme-res.cloudinary.com/image/upload/eth.png');
const solana = asset('solana-usdc', 'https://asset-images.defined.fi/usdc.png');
function asset(uniqueId: string, icon_url?: string): Asset {
  return { uniqueId, icon_url, shadowColor: { light: '#000' } };
}
function render(assetType: 'input' | 'output' = 'output', size = 36) {
  act(() => renderer.render(<AnimatedSwapCoinIcon assetType={assetType} size={size} />, 136, undefined, undefined));
}
function image(): ImageProps {
  const props = state.image.mock.lastCall?.[0];
  if (!props) throw new Error('Image was not rendered');
  return props;
}
function flushSelection() {
  act(() => {
    for (const reaction of state.reactions) reaction();
  });
  for (let attempts = 0; state.jsQueue.length && attempts < 10; attempts++) {
    act(() => {
      for (const callback of state.jsQueue.splice(0)) callback();
    });
  }
  expect(state.jsQueue).toHaveLength(0);
}
function expectProxy(original: string, size = 36) {
  const url = new URL(image().animatedProps.source.url);
  expect(url.hostname).toBe('rainbow.imgix.net');
  expect(decodeURIComponent(url.pathname.slice(1))).toBe(original);
  expect(url.searchParams.get('w')).toBe(String(size));
}

beforeEach(() => {
  state.input.value = evm;
  state.output.value = solana;
  state.jsQueue = [];
  state.image.mockClear();
  state.proxy.mockClear();
});
afterEach(() => act(() => renderer.unmountComponentAtNode(136)));

it.each(['input', 'output'] as const)('proxies the selected %s icon on JS at the rendered size', side => {
  render(side);
  expectProxy(side === 'input' ? (evm.icon_url ?? '') : (solana.icon_url ?? ''));
  render(side, 16);
  expectProxy(side === 'input' ? (evm.icon_url ?? '') : (solana.icon_url ?? ''), 16);
});

it('updates a mounted icon across selection changes, clearing and returning to a previous token', () => {
  render();
  expectProxy(solana.icon_url ?? '');
  state.output.value = evm;
  // The UI selection changes before the JS bridge prepares its URL.
  expect(image().animatedProps.source.url).toBe('');
  flushSelection();
  expectProxy(evm.icon_url ?? '');
  state.output.value = null;
  expect(image().animatedProps.source.url).toBe('');
  flushSelection();
  expect(image().animatedProps.source.url).toBe('');
  state.output.value = solana;
  flushSelection();
  expectProxy(solana.icon_url ?? '');
});

it('tracks URL changes for the same token without recomputing for unrelated asset updates', () => {
  render();
  const calls = state.proxy.mock.calls.length;
  state.output.value = { ...solana, shadowColor: { light: '#fff' } };
  flushSelection();
  expect(state.proxy).toHaveBeenCalledTimes(calls);
  state.output.value = { ...solana, icon_url: 'https://example.com/new-usdc.png' };
  flushSelection();
  expectProxy('https://example.com/new-usdc.png');
  state.output.value = asset('missing-icon');
  flushSelection();
  expect(image().animatedProps.source.url).toBe('');
});
