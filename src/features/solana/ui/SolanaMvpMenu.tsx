import React from 'react';

import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { useNavigation } from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { Menu } from '@/screens/SettingsSheet/components/Menu';
import { MenuItem } from '@/screens/SettingsSheet/components/MenuItem';

export function SolanaMvpMenu() {
  const enabled = useIsSolanaEnabled();
  const { navigate } = useNavigation();
  if (!enabled) return null;

  return (
    <Menu header="Solana MVP · mainnet">
      <MenuItem
        size={60}
        testID="solana-mvp-enable"
        titleComponent={<MenuItem.Title text="Enable Solana for this account" />}
        onPress={() => navigate(Routes.ENABLE_SOLANA_SHEET)}
      />
    </Menu>
  );
}
