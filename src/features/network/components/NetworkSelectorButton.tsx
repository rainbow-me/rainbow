import React, { useCallback, useMemo } from 'react';

import { type RouteProp } from '@react-navigation/native';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { Bleed, Inline, Text, type TextProps } from '@/design-system';
import * as i18n from '@/languages';
import { useNavigation } from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { type RootStackParamList } from '@/navigation/types';

import { useBackendNetworksStore } from '../stores/backendNetworksStore';
import { type SupportedChainId } from '../types/supportedChainId';
import { ChainImage } from './ChainImage';

interface DefaultButtonOptions {
  iconColor?: TextProps['color'];
  iconSize?: TextProps['size'];
  iconWeight?: TextProps['weight'];
  textColor?: TextProps['color'];
  textSize?: TextProps['size'];
  textWeight?: TextProps['weight'];
}

type NetworkSelectorProps = Omit<RouteProp<RootStackParamList, 'NetworkSelector'>['params'], 'selected' | 'setSelected'>;

type NetworkSelectorButtonProps = {
  bleed?: boolean;
  disabled?: boolean;
  defaultButtonOptions?: DefaultButtonOptions;
  onSelectChain: (chainId: SupportedChainId | undefined) => void;
  selectedChainId: SupportedChainId | undefined;
} & NetworkSelectorProps;

export const NetworkSelectorButton = ({
  bleed = true,
  disabled,
  defaultButtonOptions = {},
  onSelectChain,
  selectedChainId,
  actionButton = {
    label: i18n.t(i18n.l.exchange.all_networks),
    color: 'labelSecondary',
    weight: 'bold',
  },
  ...networkSelectorProps
}: NetworkSelectorButtonProps) => {
  const { navigate } = useNavigation();
  const {
    iconColor = 'labelSecondary',
    iconSize = 'icon 13px',
    iconWeight = 'bold',
    textColor = 'label',
    textSize = '15pt',
    textWeight = 'heavy',
  } = defaultButtonOptions;

  const handleSelectChain = useCallback(
    (chainId: SupportedChainId | undefined) => {
      onSelectChain(chainId);
    },
    [onSelectChain]
  );

  const navigateToNetworkSelector = useCallback(() => {
    navigate(Routes.NETWORK_SELECTOR, {
      ...networkSelectorProps,
      actionButton,
      selected: selectedChainId,
      setSelected: handleSelectChain,
    });
  }, [handleSelectChain, navigate, networkSelectorProps, selectedChainId]);

  const displayName = useMemo(() => {
    if (!selectedChainId) return actionButton.label;
    return useBackendNetworksStore.getState().getChainsLabel()[selectedChainId];
  }, [actionButton.label, selectedChainId]);

  return (
    <Bleed horizontal={bleed ? '12px' : undefined}>
      <ButtonPressAnimation
        disabled={disabled}
        onPress={navigateToNetworkSelector}
        style={{ padding: 12 }}
        testID="network-selector-button"
      >
        <Inline alignVertical="center" space="6px" wrap={false}>
          {actionButton.icon && !selectedChainId && (
            <Text align="center" color={actionButton.color || iconColor} size={iconSize} weight={actionButton.weight || iconWeight}>
              {actionButton.icon}
            </Text>
          )}
          {selectedChainId && (
            <Bleed vertical="4px">
              <ChainImage chainId={selectedChainId} position="relative" size={16} />
            </Bleed>
          )}
          <Text color={textColor} numberOfLines={1} size={textSize} weight={textWeight}>
            {displayName}
          </Text>
          <Text align="center" color={iconColor} size={iconSize} weight={iconWeight}>
            􀆏
          </Text>
        </Inline>
      </ButtonPressAnimation>
    </Bleed>
  );
};
