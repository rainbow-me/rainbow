import { Platform } from 'react-native';

import { CASH } from '@/features/config/constants/experimental';
import { useExperimentalFlag } from '@/features/config/hooks/experimentalHooks';
import { getExperimentalFlag } from '@/features/config/stores/experimentalConfigStore';
import { getRemoteConfig, useRemoteConfig } from '@/features/config/stores/remoteConfig';

/**
 * Cash is gated by the remote `cash_enabled` flag in production. The `CASH`
 * experimental flag is an in-app override so it can be toggled from Developer Settings.
 * Add Cash pays with Apple Pay, so Cash is iOS only.
 */
export function useIsCashEnabled(): boolean {
  const { cash_enabled } = useRemoteConfig('cash_enabled');
  const cashExperimentalEnabled = useExperimentalFlag(CASH);
  return Platform.OS === 'ios' && (cashExperimentalEnabled || cash_enabled);
}

export function getIsCashEnabled(): boolean {
  return Platform.OS === 'ios' && (getExperimentalFlag(CASH) || Boolean(getRemoteConfig().cash_enabled));
}
