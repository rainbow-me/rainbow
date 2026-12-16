import { useMemo } from 'react';

import { useAddCashRoute } from '@/features/cash/navigation/useAddCashRoute';
import { useHyperliquidAccountStore } from '@/features/perps/stores/hyperliquidAccountStore';
import useAccountSettings from '@/hooks/useAccountSettings';
import * as i18n from '@/languages';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useUserAssetSearch } from '@/state/assets/userAssetsSearch';

type OpenPositionPrerequisite = {
  label: string;
  navigate: () => void;
};

/** The funding step a wallet must take before it can open a perp position, if any */
export function useOpenPositionPrerequisite(): OpenPositionPrerequisite | undefined {
  const hasPerpsBalance = useHyperliquidAccountStore(state => state.hasBalance());
  const hasDefaultAssets = useUserAssetSearch(s => s.defaultAssetIds.length > 0);
  const { navigateToAddCash } = useAddCashRoute();
  const { language } = useAccountSettings();

  return useMemo(() => {
    if (hasPerpsBalance) return undefined;
    if (hasDefaultAssets) return { label: i18n.t(i18n.l.perps.deposit.title), navigate: navigateToDeposit };
    return { label: i18n.t(i18n.l.perps.actions.fund_wallet), navigate: () => navigateToAddCash() };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasDefaultAssets, hasPerpsBalance, language, navigateToAddCash]);
}

function navigateToDeposit() {
  Navigation.handleAction(Routes.PERPS_DEPOSIT_SCREEN);
}
