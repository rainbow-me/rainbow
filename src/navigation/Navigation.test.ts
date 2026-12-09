import { type NavigationContainerRef, type NavigationState } from '@react-navigation/native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { prefetchRoute } from '@/navigation/prefetchRegistry';
import { setActiveRoute } from '@/state/navigation/navigationStore';

import { replaceBeneath, setNavigationRef } from './Navigation';
import Routes from './routesNames';
import { type RootStackParamList } from './types';

vi.mock('@react-navigation/native', () => vi.importActual('@react-navigation/routers'));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('@/navigation/prefetchRegistry', () => ({ prefetchRoute: vi.fn() }));
vi.mock('@/state/navigation/navigationStore', () => ({ setActiveRoute: vi.fn() }));
vi.mock('./virtualNavigators', () => ({ VIRTUAL_NAVIGATORS: {} }));

const params = { address: '0x1111111111111111111111111111111111111111', chainId: 8453, asset: { decimals: 18 } } as never;

function stack(key: string, names: string[], nested?: NavigationState): NavigationState {
  const routes = names.map((name, index) => ({
    key: `${name}-${key}`,
    name,
    ...(nested && index === names.length - 1 ? { state: nested } : {}),
  }));
  return { key, index: names.length - 1, routeNames: names, routes, stale: false, type: 'stack' } as NavigationState;
}

const sheets = stack('sheets', [Routes.WALLET_SCREEN, Routes.EXPANDED_ASSET_SHEET_V2, Routes.UNDERLYING_ASSET_SHEET]);

function mountRef(rootState: NavigationState) {
  const dispatch = vi.fn(() => expect(prefetchRoute).toHaveBeenCalledWith(Routes.EXPANDED_ASSET_SHEET_V2, params));
  setNavigationRef({
    dispatch,
    getRootState: () => rootState,
    isReady: () => true,
  } as unknown as NavigationContainerRef<RootStackParamList>);
  return dispatch;
}

describe('replaceBeneath', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  // Lifts Android's block on rapid sheet navigation between cases
  afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
  });

  it.each([
    ['in the root stack', sheets],
    ['in a nested sheet navigator', stack('root', ['MainNativeBottomSheetNavigation'], sheets)],
  ])('drops the current screen and replaces the one beneath it %s', (_, rootState) => {
    const dispatch = mountRef(rootState);

    replaceBeneath(Routes.EXPANDED_ASSET_SHEET_V2, params);

    expect(dispatch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        type: 'RESET',
        target: 'sheets',
        payload: expect.objectContaining({
          index: 1,
          routes: [sheets.routes[0], { name: Routes.EXPANDED_ASSET_SHEET_V2, params }],
        }),
      })
    );
    expect(setActiveRoute).toHaveBeenCalledWith(Routes.EXPANDED_ASSET_SHEET_V2);
  });

  it('does nothing when no screen sits beneath the current one', () => {
    const dispatch = mountRef(stack('sheets', [Routes.WALLET_SCREEN]));

    replaceBeneath(Routes.EXPANDED_ASSET_SHEET_V2, params);

    expect(dispatch).not.toHaveBeenCalled();
  });
});
