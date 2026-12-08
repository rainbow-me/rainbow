import React, { useCallback } from 'react';
import { InteractionManager } from 'react-native';

import { useDispatch } from 'react-redux';

import { analytics } from '@/analytics';
import { Separator, Stack } from '@/design-system';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { isEvmNetwork } from '@/features/network/utils/evmNetwork';
import { isL2Chain } from '@/handlers/web3';
import useAccountSettings from '@/hooks/useAccountSettings';
import { settingsUpdateNetwork } from '@/redux/settings';

import { Menu } from './Menu';
import { MenuContainer } from './MenuContainer';
import { MenuItem } from './MenuItem';

interface NetworkSectionProps {
  inDevSection?: boolean;
}

export const NetworkSection = ({ inDevSection }: NetworkSectionProps) => {
  const { chainId, testnetsEnabled } = useAccountSettings();
  const dispatch = useDispatch();

  const onNetworkChange = useCallback(
    async (chainId: ChainId) => {
      dispatch(settingsUpdateNetwork(chainId));
      InteractionManager.runAfterInteractions(async () => {
        analytics.track(analytics.event.changedNetwork, { chainId });
      });
    },
    [dispatch]
  );

  const renderNetworkList = useCallback(() => {
    return Object.values(useBackendNetworksStore.getState().getDefaultChains())
      .filter(isEvmNetwork)
      .filter(({ id }) => !isL2Chain({ chainId: id }))
      .map(({ name, id, testnet }) => (
        <MenuItem
          disabled={!testnetsEnabled && testnet}
          key={id}
          onPress={() => onNetworkChange(id)}
          rightComponent={id === chainId && <MenuItem.StatusIcon status="selected" />}
          size={52}
          testID={`${id}-network`}
          titleComponent={
            <MenuItem.Title disabled={!testnetsEnabled && testnet} text={name} weight={inDevSection ? 'medium' : 'semibold'} />
          }
        />
      ));
  }, [inDevSection, chainId, onNetworkChange, testnetsEnabled]);

  return inDevSection ? (
    <Stack separator={<Separator color="divider60 (Deprecated)" />}>{renderNetworkList()}</Stack>
  ) : (
    <MenuContainer>
      <Menu>{renderNetworkList()}</Menu>
    </MenuContainer>
  );
};
