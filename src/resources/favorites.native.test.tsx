import React, { act } from 'react';

import { address } from '@solana/addresses';
import { type BaseStoreOptions, type createBaseStore, type StateCreator } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, assert, beforeEach, expect, it, vi } from 'vitest';

import ExchangeAssetList, { type EnrichedExchangeAsset } from '@/components/ExchangeAssetList';
import { getUniqueId } from '@/entities/assetId';
import { type RainbowToken } from '@/entities/tokens';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { getFavoriteAssets, getFavorites, getSavedFavoriteId, toggleFavorite, useFavorites } from './favorites';

type State = { favorites: Record<string, RainbowToken> | undefined };
type DiscoverRow = { favorite: boolean; toggleFavorite: (onNewEmoji: () => void) => Promise<void> };
const mocks = vi.hoisted(() => ({
  store: undefined as unknown as ReturnType<typeof createBaseStore<State>>,
  fetch: vi.fn(),
  haptics: vi.fn(),
  rows: [] as DiscoverRow[],
  navigation: {},
  theme: {},
}));
vi.mock('react-native', async original => ({
  ...(await original<typeof import('react-native')>()),
  SectionList: ({ sections }: { sections: { data: DiscoverRow[] }[] }) => {
    mocks.rows = sections.flatMap(section => section.data);
    return null;
  },
}));
vi.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
vi.mock('react-native-turbo-haptics', () => ({ triggerHaptics: mocks.haptics }));
vi.mock('@/components/asset-list/RecyclerAssetList2/FastComponents/FastCurrencySelectionRow', () => ({ default: () => null }));
vi.mock('@/components/contacts', () => ({ ContactRow: () => null }));
vi.mock('@/components/exchangeAssetRowContextMenuProps', () => ({ default: () => ({}) }));
vi.mock('@/components/ExchangeTokenRow', () => ({ default: () => null }));
vi.mock('@/components/text', () => ({ GradientText: () => null }));
vi.mock('@/components/toasts', () => ({ CopyToast: () => null, ToastPositionContainer: () => null }));
vi.mock('@/components/easing-gradient/EasingGradient', () => ({ EasingGradient: () => null }));
vi.mock('@/design-system', () => ({ Box: ({ children }: React.PropsWithChildren) => children }));
vi.mock('@/hooks/useAccountSettings', () => ({ default: () => ({ nativeCurrency: 'USD', nativeCurrencySymbol: '$' }) }));
vi.mock('@/hooks/useAndroidScrollViewGestureHandler', () => ({ default: () => ({}) }));
vi.mock('@/navigation/Navigation', () => ({ useNavigation: () => mocks.navigation }));
vi.mock('@/styles', () => ({ colors: {} }));
vi.mock('@/theme/ThemeContext', () => ({ useTheme: () => mocks.theme }));
vi.mock('@storesjs/stores', async original => {
  const stores = await original<typeof import('@storesjs/stores')>();
  return {
    ...stores,
    createBaseStore: <S,>(initializer: StateCreator<S>, options?: BaseStoreOptions<S>) => {
      const store = stores.createBaseStore(initializer, options);
      if (options?.storageKey === 'favoritedTokens') mocks.store = store as unknown as typeof mocks.store;
      return store;
    },
  };
});
vi.mock('@/env', () => ({ IS_TEST: false, IS_DEV: false, IS_PROD: false }));
vi.mock('@/analytics', () => ({ analytics: { event: { addFavoriteToken: 'add_favorite_token' }, track: vi.fn() } }));
vi.mock('@tanstack/react-query', () => ({ useQuery: vi.fn() }));
vi.mock('@/react-query', () => ({
  createQueryKey: (key: string) => [key],
  queryClient: { getQueryData: () => undefined, fetchQuery: (_: unknown, fetcher: () => unknown) => fetcher() },
}));
vi.mock('./assets/externalAssetsQuery', () => ({ externalTokenQueryKey: () => ['external'], fetchExternalToken: mocks.fetch }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      getChainsNativeAsset: () => ({}),
      getChainsName: () => ({ 1: 'mainnet', 8453: 'base', [SOLANA_CHAIN_ID]: 'solana' }),
    }),
  },
}));
vi.mock('@/utils/promise', () => ({ default: { PromiseAllWithFails: (promises: Promise<unknown>[]) => Promise.allSettled(promises) } }));

const mainnetAddress = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const baseAddress = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const mint = address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
const mainnet: RainbowToken = {
  address: mainnetAddress,
  chainId: 1,
  uniqueId: getUniqueId(mainnetAddress, 1),
  mainnetAddress,
  name: 'USD Coin',
  symbol: 'USDC',
  decimals: 6,
  isNativeAsset: false,
  networks: {
    1: { address: mainnetAddress, decimals: 6 },
    8453: { address: baseAddress, decimals: 6 },
    [SOLANA_CHAIN_ID]: { address: mint, decimals: 6 },
  },
};
const base: RainbowToken = { ...mainnet, address: baseAddress, chainId: 8453, uniqueId: getUniqueId(baseAddress, 8453) };
// Some callers carry deployment mappings without the derived mainnetAddress field.
const solana: RainbowToken = {
  ...mainnet,
  address: mint,
  chainId: SOLANA_CHAIN_ID,
  uniqueId: getUniqueId(mint, SOLANA_CHAIN_ID),
  mainnetAddress: undefined,
};
const deployments = [mainnet, base, solana];
const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
let membership: boolean[];
function Membership() {
  const { favoritesMetadata } = useFavorites();
  membership = deployments.map(token => getSavedFavoriteId(token, favoritesMetadata) !== undefined);
  return null;
}

function PairMembership({ tokens }: { tokens: [RainbowToken, RainbowToken] }) {
  const { favoritesMetadata } = useFavorites();
  membership = tokens.map(token => getSavedFavoriteId(token, favoritesMetadata) !== undefined);
  return null;
}

beforeEach(() => {
  mocks.store.setState({ favorites: {} });
  mocks.store.persist?.clearStorage();
  mocks.fetch.mockReset();
  mocks.haptics.mockClear();
  mocks.fetch.mockImplementation(async ({ chainId }) => deployments.find(token => token.chainId === chainId));
  act(() => renderer.render(<Membership />, 154, undefined, undefined));
});
afterEach(() => {
  act(() => renderer.unmountComponentAtNode(154));
});

function mountDiscover() {
  act(() =>
    renderer.render(
      <ExchangeAssetList
        ref={React.createRef()}
        footerSpacer={false}
        itemProps={{ onPress: vi.fn(), showBalance: false, showFavoriteButton: true }}
        items={[{ title: '', data: [mainnet as EnrichedExchangeAsset] }]}
        query=""
        testID="discover"
      />,
      154,
      undefined,
      undefined
    )
  );
}

it('Discover displays saved favorites and follows changes made elsewhere', async () => {
  mocks.store.setState({ favorites: { [mainnet.uniqueId]: mainnet } });
  mountDiscover();
  expect(mocks.rows[0].favorite).toBe(true);
  const initialRow = mocks.rows[0];

  const onNewEmoji = vi.fn();
  let toggle!: Promise<void>;
  act(() => {
    toggle = mocks.rows[0].toggleFavorite(onNewEmoji);
  });
  expect(mocks.rows[0].favorite).toBe(false);
  expect(mocks.store.getState().favorites).toEqual({});
  await act(async () => toggle);
  expect(mocks.haptics).toHaveBeenCalledWith('selection');
  expect(onNewEmoji).not.toHaveBeenCalled();
  expect(mocks.fetch).not.toHaveBeenCalled();

  await act(async () => toggleFavorite(base));
  expect(mocks.rows[0].favorite).toBe(true);
  await act(async () => toggleFavorite(solana));
  expect(mocks.rows[0].favorite).toBe(false);
  // Only `favorite` may change, or every row rerenders.
  expect({ ...mocks.rows[0], favorite: true }).toEqual(initialRow);
});

it.each([true, false])('Discover animates the star on tap, then fills it and plays the haptic after saving (success=%s)', async success => {
  mountDiscover();
  let resolve!: (token: RainbowToken) => void;
  let reject!: (error: Error) => void;
  mocks.fetch.mockImplementation(
    () =>
      new Promise<RainbowToken>((done, fail) => {
        resolve = done;
        reject = fail;
      })
  );
  const onNewEmoji = vi.fn();
  let toggle!: Promise<void>;
  act(() => {
    toggle = mocks.rows[0].toggleFavorite(onNewEmoji);
  });
  expect(mocks.rows[0].favorite).toBe(false);
  expect(mocks.haptics).not.toHaveBeenCalled();
  expect(onNewEmoji).toHaveBeenCalledOnce();

  await act(async () => {
    if (success) resolve(mainnet);
    else reject(new Error('metadata unavailable'));
    await toggle;
  });
  expect(mocks.rows[0].favorite).toBe(success);
  expect(onNewEmoji).toHaveBeenCalledOnce();
  expect(mocks.haptics.mock.calls).toEqual(success ? [['notificationSuccess']] : []);
});

it.each([base, solana])('shares favorite membership across deployments when added on $chainId', async selected => {
  expect(membership).toEqual([false, false, false]);
  await act(async () => toggleFavorite(selected));

  expect(membership).toEqual([true, true, true]);
  expect(mocks.fetch).toHaveBeenCalledWith({ address: mainnetAddress, chainId: 1, currency: 'USD' });
  const favorites = mocks.store.getState().favorites;
  assert(favorites);
  expect(Object.keys(favorites)).toEqual([mainnet.uniqueId]);
  const projected = deployments.flatMap(token => getFavoriteAssets(favorites, token.chainId));
  expect(projected.map(token => token.uniqueId)).toEqual(deployments.map(token => token.uniqueId));
  expect(projected[2].address).toBe(mint);

  await act(async () => {
    await getFavorites();
  });
  expect(membership).toEqual([true, true, true]);
  expect(Object.keys(mocks.store.getState().favorites ?? {})).toEqual([mainnet.uniqueId]);

  const otherDeployment = projected.find(token => token.chainId === (selected.chainId === SOLANA_CHAIN_ID ? 8453 : SOLANA_CHAIN_ID));
  assert(otherDeployment);
  mocks.fetch.mockClear();
  await act(async () => toggleFavorite(otherDeployment));
  expect(membership).toEqual([false, false, false]);
  expect(mocks.store.getState().favorites).toEqual({});
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it.each([8453, SOLANA_CHAIN_ID])('finds a mapped favorite without an Ethereum deployment when added on %s', async chainId => {
  const networks: RainbowToken['networks'] = {
    8453: { address: baseAddress, decimals: 6 },
    [SOLANA_CHAIN_ID]: { address: mint, decimals: 6 },
  };
  const tokens: [RainbowToken, RainbowToken] = [
    { ...base, mainnetAddress: undefined, networks },
    { ...solana, networks },
  ];
  const selected = tokens.find(token => token.chainId === chainId);
  const other = tokens.find(token => token.chainId !== chainId);
  assert(selected && other);
  mocks.fetch.mockImplementation(async ({ chainId }) => tokens.find(token => token.chainId === chainId));
  act(() => renderer.render(<PairMembership tokens={tokens} />, 154, undefined, undefined));
  expect(membership).toEqual([false, false]);

  await act(async () => toggleFavorite(selected));
  expect(membership).toEqual([true, true]);
  const favorites = mocks.store.getState().favorites;
  assert(favorites);
  expect(Object.keys(favorites)).toEqual([selected.uniqueId]);
  expect(tokens.flatMap(token => getFavoriteAssets(favorites, token.chainId)).map(token => token.uniqueId)).toEqual(
    tokens.map(token => token.uniqueId)
  );

  mocks.fetch.mockClear();
  await act(async () => toggleFavorite(other));
  expect(membership).toEqual([false, false]);
  expect(mocks.store.getState().favorites).toEqual({});
  expect(mocks.fetch).not.toHaveBeenCalled();
});
