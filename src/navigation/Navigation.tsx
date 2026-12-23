import { useMemo } from 'react';
import { Platform } from 'react-native';

import {
  CommonActions,
  StackActions,
  useNavigation as useReactNavigation,
  type NavigationAction,
  type NavigationContainerRef,
  type NavigationState,
  type Route as ReactNavigationRoute,
} from '@react-navigation/native';
import { type StackNavigationOptions, type StackNavigationProp } from '@react-navigation/stack';
import { useCallbackOne } from 'use-memo-one';

import { IS_DEV } from '@/env';
import { prefetchRoute } from '@/navigation/prefetchRegistry';
import { type NativeStackState } from '@/react-native-cool-modals/types';
import { setActiveRoute } from '@/state/navigation/navigationStore';

import { type BottomSheetNavigationOptions } from './bottom-sheet/types';
import Routes, { NATIVE_ROUTES, type Route } from './routesNames';
import { type RootStackParamList, type RoutesWithOptionalParams } from './types';
import { VIRTUAL_NAVIGATORS } from './virtualNavigators';

// ============ Navigation Ref ================================================= //

let navigationRef: NavigationContainerRef<RootStackParamList> | null = null;

// ============ Public Types =================================================== //

export type { Route };

export type NavigateArgs<RouteName extends Route> = RouteName extends RoutesWithOptionalParams
  ? [screen: RouteName, params?: RootStackParamList[RouteName]]
  : [screen: RouteName, params: RootStackParamList[RouteName]];

// ============ Internal Types ================================================= //

/**
 * Defines the type of `action` in `navigationRef.dispatch(action)`.
 */
type DispatchActionParam = NavigationAction | ((state: NavigationState) => NavigationAction);

/**
 * Extended navigation options with custom sheet properties.
 */
type ExtendedStackNavigationOptions = Partial<StackNavigationOptions> & {
  /** Whether dragging an iOS sheet down closes it. */
  allowsDragToDismiss?: boolean;
  /** Whether dragging an Android sheet down closes it. */
  enablePanDownToClose?: boolean;
  /** Android screen container height, independent of snap points. */
  screenContainerHeight?: BottomSheetNavigationOptions['screenContainerHeight'];
  limitActiveModals?: boolean;
  /** iOS sheet height in its expanded state. */
  longFormHeight?: number;
  /** iOS sheet height in its shorter open state. */
  shortFormHeight?: number;
  onWillDismiss?: () => void;
};

// ============ Hooks ========================================================== //

export function useNavigation<RouteName extends Route>() {
  const navigation = useReactNavigation<StackNavigationProp<RootStackParamList, RouteName>>();

  const goBack = useCallbackOne(() => {
    navigation.goBack();
    const newActiveRoute = getActiveRouteName();
    if (newActiveRoute) setActiveRoute(newActiveRoute);
  }, [navigation.goBack]);

  const setOptions = useCallbackOne((params: ExtendedStackNavigationOptions) => navigation.setOptions(params), [navigation.setOptions]);

  return useMemo(
    () => ({
      ...navigation,
      goBack,
      navigate,
      replace,
      setOptions,
      setParams,
    }),
    [navigation, goBack, setOptions]
  );
}

// ============ Core Navigation Functions ====================================== //

/**
 * Navigates back to the previous screen.
 */
export function goBack(): void {
  if (navigationRef?.isReady()) {
    navigationRef.goBack();
    const newActiveRoute = getActiveRouteName();
    if (newActiveRoute) setActiveRoute(newActiveRoute);
  }
}

/**
 * Navigates to a screen from anywhere in the app.
 */
export function navigate<RouteName extends Route>(...args: NavigateArgs<RouteName>): void {
  const [routeName, params] = args;
  dispatchAction(CommonActions.navigate({ name: routeName, params }), routeName, params);
}

/**
 * Replaces the current screen in the stack.
 */
export function replace<RouteName extends Route>(...args: NavigateArgs<RouteName>): void {
  const [routeName, params] = args;
  dispatchAction(StackActions.replace(routeName, params), routeName, params);
}

/**
 * Closes the current screen and merges `params` into those of the `routeName` screen beneath it, which renders them in place.
 * Acts on the focused navigator, so the screen beneath must be in the same navigator as the current one.
 */
export function goBackWithParams<RouteName extends Route>(routeName: RouteName, params: RootStackParamList[RouteName]): void {
  const state = navigationRef?.isReady() ? getFocusedNavigatorState(navigationRef.getRootState()) : undefined;
  const beneath = state?.routes[state.index - 1];
  if (!state || beneath?.name !== routeName) return;
  prefetchRoute(routeName, params);
  navigationRef?.dispatch({ ...CommonActions.setParams(params ?? {}), source: beneath.key, target: state.key });
  goBack();
}

/**
 * Replaces the screen beneath the current one with `routeName`, then closes the current one, so it reveals the new
 * screen instead of pushing it on top.
 */
export function goBackReplacing<RouteName extends Route>(routeName: RouteName, params: RootStackParamList[RouteName]): void {
  const state = navigationRef?.isReady() ? getFocusedNavigatorState(navigationRef.getRootState()) : undefined;
  const beneath = state?.routes[state.index - 1];
  if (!state || !beneath) return;
  prefetchRoute(routeName, params);
  const replacement = { key: `${routeName}-${Date.now()}`, name: routeName, params };
  const routes = state.routes.map(route => (route.key === beneath.key ? replacement : route));
  navigationRef?.dispatch({ ...CommonActions.reset({ ...state, routes }), target: state.key });
  goBack();
}

// ============ Active Route Helpers =========================================== //

/**
 * Returns the current active route.
 */
export function getActiveRoute<RouteName extends Route>(): ReactNavigationRoute<
  RouteName | string,
  RootStackParamList[RouteName] | object | undefined
> | null {
  const route = navigationRef?.getCurrentRoute() ?? null;
  if (!route) return null;
  assertRoute(route.name);
  return VIRTUAL_NAVIGATORS[route.name]?.getActiveRouteState() ?? route;
}

/**
 * Returns the name of the current active route.
 */
export function getActiveRouteName(): Route | null {
  const route = getActiveRoute();
  if (!route) return null;
  assertRoute(route.name);
  return route.name;
}

// ============ Utility Functions ============================================== //

/**
 * Returns a reference to the top-level `navigationRef`.
 */
export function getNavigationRef(): NavigationContainerRef<RootStackParamList> | null {
  return navigationRef;
}

/**
 * Gets the current navigation state.
 */
export function getState(): NavigationState | null {
  return navigationRef?.getState() ?? null;
}

/**
 * Sets parameters for the current route.
 */
export function setParams<RouteName extends Route>(params: RootStackParamList[RouteName]): void {
  if (navigationRef?.isReady()) {
    navigationRef.setParams(params);
  }
}

/**
 * Sets the top-level `navigationRef`.
 */
export function setNavigationRef(ref: NavigationContainerRef<RootStackParamList> | null): void {
  if (navigationRef !== ref) pendingRouteKey = null;
  navigationRef = ref;
}

// ============ Internal Helpers =============================================== //

const ROUTES_SET = IS_DEV ? new Set<Route>(Object.values(Routes)) : undefined;

function assertRoute(route: Route | string): asserts route is Route {
  if (!ROUTES_SET) return;
  if (!ROUTES_SET.has(route as Route)) {
    throw new Error(`[assertRoute] Invalid route: ${route}`);
  }
}

/**
 * The innermost navigator on the focused path: the root stack on iOS, a nested sheet navigator on Android.
 */
function getFocusedNavigatorState(state: NavigationState): NavigationState {
  const nested = state.routes[state.index]?.state;
  return nested ? getFocusedNavigatorState(nested as NavigationState) : state;
}

/**
 * Internal helper for dispatching navigation actions.
 */
function dispatchAction<RouteName extends Route>(
  action: DispatchActionParam,
  routeName: RouteName,
  params: RootStackParamList[RouteName]
): void {
  if (Platform.OS !== 'ios' && NATIVE_ROUTES.has(routeName)) {
    const wasBlocked = blocked;
    block();
    if (wasBlocked) return;
  }

  const navigation = navigationRef;
  if (!navigation?.isReady()) return;

  const state = Platform.OS === 'ios' ? (navigation.getRootState() as NativeStackState) : undefined;
  const source = state?.routes[state.index];
  const requestsPresentation = state?.routeNames.includes(routeName) ?? false;
  if (requestsPresentation && source) {
    if (pendingRouteKey === source.key) return;
    pendingRouteKey = source.key;
  }

  try {
    pendingRouteChangeId += 1;
    prefetchRoute(routeName, params);
    setActiveRoute(VIRTUAL_NAVIGATORS[routeName]?.getActiveRoute() ?? routeName);
    navigation.dispatch(action);
  } finally {
    if (requestsPresentation && navigationRef === navigation) {
      const next = navigation.getRootState() as NativeStackState;
      const destination = next.routes[next.index];
      pendingRouteKey = destination.presentationRequest !== source?.presentationRequest ? destination.key : null;
    }
  }
}

// ============ Sheet Handling ================================================= //

let blocked = false;
let timeout: ReturnType<typeof setTimeout> | null = null;
let pendingRouteChangeId = 0;
let pendingRouteKey: string | null = null;

export function acknowledgePresentation(navigatorKey: string, routeKey: string, presentationRequest: number): void {
  if (pendingRouteKey !== routeKey) return;
  const state = navigationRef?.getRootState() as NativeStackState | undefined;
  const route = state?.routes[state.index];
  if (state?.key === navigatorKey && route?.key === routeKey && route.presentationRequest === presentationRequest) {
    pendingRouteKey = null;
  }
}

/**
 * Called after a sheet has finished closing.
 */
export function onDidPop(): void {
  pendingRouteChangeId += 1;
  const requestId = pendingRouteChangeId;
  queueMicrotask(() => {
    if (requestId !== pendingRouteChangeId) return;
    const newActiveRoute = getActiveRouteName();
    if (newActiveRoute) setActiveRoute(newActiveRoute);
  });
}

/**
 * Temporarily blocks rapid navigation actions.
 */
function block(): void {
  blocked = true;
  if (timeout !== null) {
    clearTimeout(timeout);
    timeout = null;
  }
  timeout = setTimeout(() => (blocked = false), 200);
}

// ============ Navigation Service ============================================= //

export default {
  getActiveRoute,
  getActiveRouteName,
  getState,
  goBack,
  goBackReplacing,
  goBackWithParams,
  handleAction: navigate,
  replace,
  setParams,
  setNavigationRef,
} as const;
