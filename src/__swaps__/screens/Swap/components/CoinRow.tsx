import React, { useCallback, useMemo } from 'react';
import { type GestureResponderEvent } from 'react-native';

import { startCase } from 'lodash';
import { triggerHaptics } from 'react-native-turbo-haptics';

import { BalancePill } from '@/__swaps__/screens/Swap/components/BalancePill';
import { CoinRowButton } from '@/__swaps__/screens/Swap/components/CoinRowButton';
import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import ContextMenuButton from '@/components/native-context-menu/contextMenu';
import { Box, Column, Columns, HitSlop, Inline, Text } from '@/design-system';
import { type RainbowToken } from '@/entities/tokens';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { getBlockExplorer, openAddressInBlockExplorer, openTokenInBlockExplorer } from '@/features/network/utils/blockExplorer';
import { setClipboard } from '@/hooks/useClipboard';
import * as i18n from '@/languages';
import { toggleFavorite, useIsFavorite } from '@/resources/favorites';

export const COIN_ROW_WITH_PADDING_HEIGHT = 56;

type CoinRowAsset = RainbowToken & { colors?: { primary?: string; fallback?: string } };

export function CoinRow<Asset extends CoinRowAsset>({
  asset,
  height = COIN_ROW_WITH_PADDING_HEIGHT,
  testID,
  output = false,
  subtitle = asset.symbol,
  balance,
  onPress,
  hideFavoriteButton = false,
  isSupportedChain = true,
  explorerType = 'address',
}: {
  asset: Asset;
  height?: number;
  testID?: string;
  output?: boolean;
  subtitle?: string;
  balance?: string;
  onPress: (asset: Asset) => void;
  hideFavoriteButton?: boolean;
  isSupportedChain?: boolean;
  explorerType?: 'address' | 'token';
}) {
  const { address: tokenAddress, chainId, name, symbol, icon_url: iconUrl, isVerified } = asset;
  const address = explorerType === 'token' && asset.isNativeAsset ? undefined : tokenAddress;
  const color = asset.colors?.primary;
  const isFavorite = useIsFavorite(asset);
  const favoritesIconColor = useMemo(() => (isFavorite ? '#FFCB0F' : undefined), [isFavorite]);
  const onToggleFavorite = useCallback(() => void toggleFavorite(asset), [asset]);
  const handlePress = useCallback(
    (event?: GestureResponderEvent) => {
      event?.stopPropagation();
      onPress(asset);
    },
    [asset, onPress]
  );

  return (
    <Box testID={testID} style={{ height, width: '100%' }}>
      <Columns alignVertical="center">
        <Column>
          <ButtonPressAnimation onPress={handlePress} scaleTo={0.95}>
            <HitSlop vertical="10px">
              <Box
                alignItems="center"
                paddingLeft="20px"
                paddingRight={!output ? '20px' : undefined}
                paddingVertical="10px"
                flexDirection="row"
                justifyContent="space-between"
                width="full"
                gap={12}
              >
                <Box flexDirection="row" gap={10} flexShrink={1} justifyContent="center">
                  <RainbowCoinIcon size={36} icon={iconUrl} chainId={chainId} symbol={symbol} color={color} chainSize={16} />
                  <Box gap={10} flexShrink={1} justifyContent="center">
                    <Text color="label" size="17pt" weight="semibold" numberOfLines={1} ellipsizeMode="tail">
                      {name}
                    </Text>
                    <Inline alignVertical="center" space={{ custom: 5 }} wrap={false}>
                      <Text color="labelTertiary" numberOfLines={1} size="13pt" weight="semibold">
                        {subtitle}
                      </Text>
                    </Inline>
                  </Box>
                </Box>
                {!output && <BalancePill balance={balance ?? ''} />}
              </Box>
            </HitSlop>
          </ButtonPressAnimation>
        </Column>
        {output && (
          <Column width="content">
            <Box paddingLeft="12px" paddingRight="20px">
              <Inline space="10px">
                {address ? (
                  <InfoButton
                    address={address}
                    chainId={chainId}
                    isSupportedChain={isSupportedChain}
                    isVerified={asset.isNativeAsset || isVerified}
                    explorerType={explorerType}
                  />
                ) : (
                  // Native assets without a token address have no contract action.
                  <CoinRowButton icon="􀅳" outline size="icon 14px" disabled />
                )}
                {!hideFavoriteButton && <CoinRowButton color={favoritesIconColor} onPress={onToggleFavorite} icon="􀋃" weight="black" />}
              </Inline>
            </Box>
          </Column>
        )}
      </Columns>
    </Box>
  );
}

const InfoButton = ({
  address,
  chainId,
  isSupportedChain,
  isVerified,
  explorerType = 'address',
}: {
  address: string;
  chainId: SupportedChainId;
  isSupportedChain: boolean;
  isVerified: boolean | undefined;
  explorerType?: 'address' | 'token';
}) => {
  const handleCopy = useCallback(() => {
    triggerHaptics('selection');
    setClipboard(address);
  }, [address]);

  const menuConfig = useMemo(
    () => ({
      menuItems: [
        {
          actionKey: 'copyAddress',
          actionTitle: i18n.t(i18n.l.exchange.coin_row.copy_contract_address),
          icon: { iconType: 'SYSTEM', iconValue: 'doc.on.doc' },
        },
        ...(isSupportedChain
          ? [
              {
                actionKey: 'blockExplorer',
                actionTitle: i18n.t(i18n.l.exchange.coin_row.view_on, {
                  blockExplorerName: startCase(getBlockExplorer({ chainId })),
                }),
                icon: { iconType: 'SYSTEM', iconValue: 'link' },
              },
            ]
          : []),
      ],
      menuTitle: `${isVerified ? i18n.t(i18n.l.token_search.section_header.verified) : i18n.t(i18n.l.token_search.section_header.unverified)} ${i18n.t(i18n.l.exchange.coin_row.token)}`,
    }),
    [chainId, isSupportedChain, isVerified]
  );

  const handlePressMenuItem = ({ nativeEvent: { actionKey } }: { nativeEvent: { actionKey: string } }): void => {
    if (actionKey === 'copyAddress') {
      handleCopy();
    } else if (actionKey === 'blockExplorer' && isSupportedChain) {
      const openExplorer = explorerType === 'token' ? openTokenInBlockExplorer : openAddressInBlockExplorer;
      openExplorer({ address, chainId });
    }
  };

  return (
    <ContextMenuButton menuConfig={menuConfig} onPressMenuItem={handlePressMenuItem} testID={`coin-row-info-button-${address}`}>
      <CoinRowButton icon="􀅳" outline size="icon 14px" />
    </ContextMenuButton>
  );
};
