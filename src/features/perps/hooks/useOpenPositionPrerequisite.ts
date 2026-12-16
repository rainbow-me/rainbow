import { useMemo } from 'react';

import { useAddCashRoute } from '@/features/cash/navigation/useAddCashRoute';
import { useHyperliquidAccountStore } from '@/features/perps/stores/hyperliquidAccountStore';
import * as i18n from '@/languages';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useUserAssetSearch } from '@/state/assets/userAssetsSearch';

export type OpenPositionPrerequisite = {
  type: 'fund_wallet' | 'deposit';
  label: string;
  navigate: () => void;
};

/** The funding step a wallet must take before it can open a perp position, if any */
export function useOpenPositionPrerequisite(): OpenPositionPrerequisite | undefined {
  const hasPerpsBalance = useHyperliquidAccountStore(state => Number(state.getBalance()) !== 0);
  const hasDefaultAssets = useUserAssetSearch(s => s.defaultAssetIds.length > 0);
  const { navigateToAddCash } = useAddCashRoute();

  return useMemo(() => {
    if (!hasDefaultAssets)
      return { type: 'fund_wallet', label: i18n.t(i18n.l.perps.actions.fund_wallet), navigate: () => navigateToAddCash() };
    if (!hasPerpsBalance) return { type: 'deposit', label: i18n.t(i18n.l.perps.deposit.title), navigate: navigateToDeposit };
    return undefined;
  }, [hasDefaultAssets, hasPerpsBalance, navigateToAddCash]);
}

function navigateToDeposit() {
  Navigation.handleAction(Routes.PERPS_DEPOSIT_SCREEN);
}
