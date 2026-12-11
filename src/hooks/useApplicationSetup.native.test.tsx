import React, { act } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { expect, it, vi } from 'vitest';

import { type InitialRoute } from '@/navigation/initialRoute';
import Routes from '@/navigation/routesNames';

import { useApplicationSetup } from './useApplicationSetup';

vi.mock('@/features/backup/backup', () => ({ checkIdentifierOnLaunch: vi.fn() }));
vi.mock('@/features/wallet-connect/handlers/listeners', () => ({
  initListeners: vi.fn(async () => undefined),
  initWalletConnectPushNotifications: vi.fn(),
}));
vi.mock('@/model/migrations', () => ({ default: vi.fn(async () => undefined) }));
vi.mock('@/notifications/tokens', () => ({ saveFCMToken: vi.fn(async () => undefined) }));
vi.mock('@/performance/tracking', () => ({ PerformanceReports: {}, PerformanceTracking: { addReportParams: vi.fn() } }));
vi.mock('@/state/settings/loadGlobalLateData', () => ({ loadGlobalLateData: vi.fn() }));
vi.mock('@/state/wallets/walletsStore', () => ({
  loadWallets: vi.fn(async () => undefined),
  getSelectedWallet: vi.fn(),
  checkKeychainIntegrity: vi.fn(),
}));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
let route: InitialRoute | null;

function Consumer(): null {
  route = useApplicationSetup();
  return null;
}

it('chooses Welcome when there is no saved wallet', async () => {
  vi.stubGlobal('requestIdleCallback', vi.fn());
  try {
    await act(async () => renderer.render(<Consumer />, 312, undefined, undefined));
    expect(route).toBe(Routes.WELCOME_SCREEN);
  } finally {
    act(() => renderer.unmountComponentAtNode(312));
    vi.unstubAllGlobals();
  }
});
