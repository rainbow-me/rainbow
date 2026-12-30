import { type ReactElement } from 'react';

import { beforeEach, expect, it, vi } from 'vitest';

import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { AnimatedChainImage as AndroidBadge } from './AnimatedChainImage.android';
import { AnimatedChainImage as IosBadge } from './AnimatedChainImage.ios';

const state = vi.hoisted(() => ({
  input: { value: { chainId: 1 } as { chainId: number } | null },
  output: { value: { chainId: 8453 } as { chainId: number } | null },
  setChain: vi.fn(),
  reactions: [] as (() => void)[],
}));
vi.mock('react', async original => ({
  ...(await original<typeof import('react')>()),
  useMemo: (fn: () => unknown) => fn(),
  useState: (initial: () => unknown) => [initial(), state.setChain],
}));
vi.mock('react-native', () => ({ View: 'View', Image: 'Image' }));
vi.mock('react-native-reanimated', () => ({
  default: { Image: 'SolanaImage' },
  useDerivedValue: (fn: () => unknown) => ({
    get value() {
      return fn();
    },
  }),
  useAnimatedStyle: (fn: () => unknown) => fn(),
  useAnimatedProps: (fn: () => unknown) => fn(),
  useAnimatedReaction: (read: () => unknown, effect: (value: unknown, previous: unknown) => void) => {
    const previous = read();
    state.reactions.push(() => effect(read(), previous));
  },
  runOnJS: (fn: unknown) => fn,
}));
vi.mock('../providers/swap-context', () => ({
  useSwapContext: () => ({ internalSelectedInputAsset: state.input, internalSelectedOutputAsset: state.output }),
}));
vi.mock('@/components/AnimatedComponents/AnimatedFasterImage', () => ({ AnimatedFasterImage: 'EvmImage' }));
vi.mock('@/components/images/ImgixImage', () => ({ DEFAULT_FASTER_IMAGE_CONFIG: {} }));
vi.mock('@/design-system', () => ({ useColorMode: () => ({ isDarkMode: false }) }));
vi.mock('@/features/network/components/ChainImage', () => ({ getChainBadgeStyles: () => ({ containerStyle: {}, iconStyle: {} }) }));
vi.mock('@/features/network/types/backendNetworks', () => ({ ChainId: { mainnet: 1 } }));
vi.mock('@/features/network/stores/backendNetworksStore', () => {
  const store = { getChainsBadge: () => ({ 1: 'eth-badge', 8453: 'base-badge' }) };
  return { useBackendNetworksStore: Object.assign((select: (value: typeof store) => unknown) => select(store), { getState: () => store }) };
});
vi.mock('@/features/solana/constants/networkAssets', () => ({ SOLANA_NETWORK_BADGE: 123 }));

beforeEach(() => {
  state.input.value = { chainId: 1 };
  state.output.value = { chainId: 8453 };
  state.reactions = [];
  state.setChain.mockClear();
});

it('uses the context-selected chain for iOS badges and preserves mainnet hiding', () => {
  const children = (props: Parameters<typeof IosBadge>[0]) =>
    IosBadge(props).props.children as ReactElement<{ style: object[]; animatedProps: { source: { url: string } }; source: number }>[];
  expect(children({ assetType: 'output' })[0].props.animatedProps.source.url).toBe('base-badge');
  state.output.value = { chainId: SOLANA_CHAIN_ID };
  const solana = children({ assetType: 'output' });
  expect(solana[0].props.style[1]).toEqual({ display: 'none' });
  expect(solana[1].props.style[1]).toEqual({ display: 'flex' });
  expect(solana[1].props.source).toBe(123);
  expect(children({ assetType: 'input' })[0].props.animatedProps.source.url).toBe('eth');
  expect(children({ assetType: 'input', showMainnetBadge: true })[0].props.animatedProps.source.url).toBe('eth-badge');
});

it('subscribes Android badges to the selected shared value, including Solana and cleared assets', () => {
  expect(AndroidBadge({ assetType: 'output' }).props.children.props.source).toEqual({ uri: 'base-badge' });
  state.output.value = { chainId: SOLANA_CHAIN_ID };
  state.reactions[0]();
  expect(state.setChain).toHaveBeenLastCalledWith(SOLANA_CHAIN_ID);
  expect(AndroidBadge({ assetType: 'output' }).props.children.props.source).toBe(123);
  state.output.value = null;
  state.reactions[1]();
  expect(state.setChain).toHaveBeenLastCalledWith(undefined);
  expect(AndroidBadge({ assetType: 'input' }).props.children.props.source).toEqual({ uri: '' });
});
