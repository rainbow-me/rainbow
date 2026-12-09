import { type ComponentProps, type JSX } from 'react';

import { beforeEach, expect, it, vi } from 'vitest';

import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { ChainImage } from './ChainImage';

const state = vi.hoisted(() => ({ isDarkMode: false }));
vi.mock('react', () => ({
  default: {},
  memo: (component: unknown) => component,
  useMemo: (factory: () => unknown) => factory(),
}));
vi.mock('@/features/solana/constants/networkAssets', () => ({ SOLANA_NETWORK_BADGE: 7 }));
vi.mock('react-native', () => ({ Image: 'LocalImage', View: 'View' }));
vi.mock('@candlefinance/faster-image', () => ({ FasterImageView: 'RemoteImage' }));
vi.mock('@/components/images/ImgixImage', () => ({ DEFAULT_FASTER_IMAGE_CONFIG: {} }));
vi.mock('@/design-system', () => ({ useColorMode: () => state }));
vi.mock('../stores/backendNetworksStore', () => ({
  useBackendNetworksStore: { getState: () => ({ getChainsBadge: () => ({ 8453: 'https://example.com/base.png' }) }) },
}));
function render(props: ComponentProps<typeof ChainImage>): JSX.Element | null {
  return ChainImage(props) as JSX.Element | null;
}

beforeEach(() => {
  state.isDarkMode = false;
});

it('preserves the EVM registry image and visibility rules', () => {
  const row = render({ chainId: 8453 });
  expect(row?.props.children.type).toBe('RemoteImage');
  expect(row?.props.children.props.source.url).toBe('https://example.com/base.png');
  expect(ChainImage({ chainId: 8453, showBadge: false })).toBeNull();
  expect(ChainImage({ chainId: null })).toBeNull();
  expect(ChainImage({ chainId: 1 })).toBeNull();
});

it('uses the same badge layout for the bundled Solana icon', () => {
  const row = render({ chainId: SOLANA_CHAIN_ID, size: 20, badgeXPosition: -10 });
  expect(row?.props.children.type).toBe('LocalImage');
  expect(row?.props.children.props.source).toBe(7);
  expect(row?.props.children.props.style).toMatchObject({ width: 32, height: 32, left: -6, top: -4 });
  expect(row?.props.style[1]).toMatchObject({ width: 20, height: 20, left: -10 });
  expect(ChainImage({ chainId: SOLANA_CHAIN_ID, showBadge: false })).toBeNull();
});

it('preserves dark-mode clipping for both image sources', () => {
  state.isDarkMode = true;
  for (const props of [{ chainId: 8453 }, { chainId: SOLANA_CHAIN_ID }] as const) {
    const row = render(props);
    expect(row?.props.style[1]).toMatchObject({ borderRadius: 10, overflow: 'hidden' });
  }
});

it('uses the backend numeric Solana ID for the bundled badge', () => {
  const row = render({ chainId: SOLANA_CHAIN_ID });
  expect(row?.props.children.type).toBe('LocalImage');
  expect(row?.props.children.props.source).toBe(7);
  expect(render({ chainId: SOLANA_CHAIN_ID, showBadge: false })).toBeNull();
});
