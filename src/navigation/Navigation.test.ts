import { type NavigationContainerRef, type NavigationState } from '@react-navigation/native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { prefetchRoute } from '@/navigation/prefetchRegistry';

import { goBackReplacing, goBackWithParams, setNavigationRef } from './Navigation';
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
  const calls: string[] = [];
  const dispatch = vi.fn(() => calls.push('dispatch'));
  setNavigationRef({
    dispatch,
    getCurrentRoute: () => ({ name: Routes.EXPANDED_ASSET_SHEET_V2 }),
    getRootState: () => rootState,
    goBack: () => calls.push('goBack'),
    isReady: () => true,
  } as unknown as NavigationContainerRef<RootStackParamList>);
  return { calls, dispatch };
}

describe('goBackWithParams', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['in the root stack', sheets],
    ['in a nested sheet navigator', stack('root', ['MainNativeBottomSheetNavigation'], sheets)],
  ])('sets the params on the screen beneath, then closes the current one, %s', (_, rootState) => {
    const { calls, dispatch } = mountRef(rootState);

    goBackWithParams(Routes.EXPANDED_ASSET_SHEET_V2, params);

    expect(dispatch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ type: 'SET_PARAMS', payload: { params }, source: sheets.routes[1].key, target: 'sheets' })
    );
    expect(calls).toEqual(['dispatch', 'goBack']);
    expect(prefetchRoute).toHaveBeenCalledWith(Routes.EXPANDED_ASSET_SHEET_V2, params);
  });

  it('does nothing when the screen beneath is not the given route', () => {
    const { calls } = mountRef(stack('sheets', [Routes.EXPANDED_ASSET_SHEET_V2, Routes.WALLET_SCREEN, Routes.UNDERLYING_ASSET_SHEET]));

    goBackWithParams(Routes.EXPANDED_ASSET_SHEET_V2, params);

    expect(calls).toEqual([]);
    expect(prefetchRoute).not.toHaveBeenCalled();
  });
});

describe('goBackReplacing', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['in the root stack', sheets],
    ['in a nested sheet navigator', stack('root', ['MainNativeBottomSheetNavigation'], sheets)],
  ])('swaps the screen beneath for the given route, then closes the current one, %s', (_, rootState) => {
    const { calls, dispatch } = mountRef(rootState);
    const perpParams = { market: { symbol: 'xyz:NVDA' } } as never;

    goBackReplacing(Routes.PERPS_DETAIL_SCREEN, perpParams);

    expect(dispatch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        type: 'RESET',
        target: 'sheets',
        payload: expect.objectContaining({
          routes: [sheets.routes[0], expect.objectContaining({ name: Routes.PERPS_DETAIL_SCREEN, params: perpParams }), sheets.routes[2]],
        }),
      })
    );
    expect(calls).toEqual(['dispatch', 'goBack']);
    expect(prefetchRoute).toHaveBeenCalledWith(Routes.PERPS_DETAIL_SCREEN, perpParams);
  });
});
