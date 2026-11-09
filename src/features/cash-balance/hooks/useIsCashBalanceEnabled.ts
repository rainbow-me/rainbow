import { createDerivedStore } from '@storesjs/stores';

import { CASH_BALANCE } from '@/features/config/constants/experimental';
import { useExperimentalConfigStore } from '@/features/config/stores/experimentalConfigStore';
import { useRemoteConfigStore } from '@/features/config/stores/remoteConfig';

/**
 * Cash Balance wallet display is gated by the remote `cash_balance_enabled` flag in
 * production. The `CASH_BALANCE` experimental flag is an in-app override so it can be
 * toggled from Developer Settings.
 *
 * This is distinct from `useIsCashEnabled`, which gates the separate "Add Cash"
 * onramp/KYC-buy feature in `@/features/cash`.
 */
export const useIsCashBalanceEnabled = createDerivedStore(
  $ => {
    const remoteEnabled = $(useRemoteConfigStore, s => s.getRemoteConfigKey('cash_balance_enabled'));
    const experimentalEnabled = $(useExperimentalConfigStore, s => s.getFlag(CASH_BALANCE));
    return remoteEnabled || experimentalEnabled;
  },
  { lockDependencies: true }
);
