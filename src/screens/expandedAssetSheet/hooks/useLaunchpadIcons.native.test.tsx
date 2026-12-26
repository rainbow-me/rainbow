import React, { act } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, expect, it, vi } from 'vitest';

import { type Launchpad } from '@/graphql/__generated__/metadata';

import { useLaunchpadIcons } from './useLaunchpadIcons';

// A real store, so the test covers the hook's subscription to the flag
const useConfigStore = await vi.hoisted(async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return createBaseStore(() => ({ image_cdn_enabled: false }));
});

vi.mock('@/features/config/stores/remoteConfig', () => ({
  getRemoteConfig: useConfigStore.getState,
  useRemoteConfig: (key: 'image_cdn_enabled') => ({ [key]: useConfigStore(state => state[key]) }),
}));
vi.mock('react-native-dotenv', () => ({ IMGIX_DOMAIN: 'rainbow.imgix.net', IMGIX_TOKEN: 'test-secure-url-token' }));
vi.mock('react-native-quick-md5', () => ({ stringMd5: () => 'signature' }));
vi.mock('@/logger', () => ({ logger: { error: vi.fn() }, RainbowError: Error }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');

const BLOCKED_URL = 'https://crypto-exchange-logos-production.s3.us-west-2.amazonaws.com/launchpad/montra.png';
const LOOKALIKE_URL = 'https://crypto-exchange-logos-production.s3.us-west-2.amazonaws.com.example.com/launchpad/pons.jpg';

const launchpad: Launchpad = {
  name: 'Montra',
  platform: 'Pons',
  platformIconURL: LOOKALIKE_URL,
  protocol: 'Montra',
  protocolIconURL: BLOCKED_URL,
  socialInterface: '',
  socialInterfaceIconURL: '',
};

let icons: ReturnType<typeof useLaunchpadIcons>;

function Consumer({ launchpad }: { launchpad: Launchpad | undefined }) {
  icons = useLaunchpadIcons(launchpad);
  return null;
}

function render(launchpad: Launchpad | undefined): void {
  act(() => renderer.render(<Consumer launchpad={launchpad} />, 111, undefined, undefined));
}

afterEach(() => act(() => renderer.unmountComponentAtNode(111)));

it('moves a mounted blocked-host icon to the new image host when the flag changes, and leaves other icons direct', () => {
  render(launchpad);
  expect(icons).toEqual({ protocolIconUrl: expect.stringMatching(/^https:\/\/rainbow\.imgix\.net\//), platformIconUrl: LOOKALIKE_URL });

  act(() => useConfigStore.setState({ image_cdn_enabled: true }));
  expect(icons).toEqual({ protocolIconUrl: expect.stringMatching(/^https:\/\/img\.p\.rainbow\.me\//), platformIconUrl: LOOKALIKE_URL });

  render({ ...launchpad, protocolIconURL: '', platformIconURL: BLOCKED_URL });
  expect(icons).toEqual({ protocolIconUrl: undefined, platformIconUrl: expect.stringMatching(/^https:\/\/img\.p\.rainbow\.me\//) });
});
