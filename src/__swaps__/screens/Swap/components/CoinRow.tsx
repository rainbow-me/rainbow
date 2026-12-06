import React, { useCallback, useMemo } from 'react';
import { type GestureResponderEvent } from 'react-native';

import { startCase } from 'lodash';
import { triggerHaptics } from 'react-native-turbo-haptics';

import { BalancePill } from '@/__swaps__/screens/Swap/components/BalancePill';
import { CoinRowButton } from '@/__swaps__/screens/Swap/components/CoinRowButton';
import { type ParsedSearchAsset, type UniqueId } from '@/__swaps__/types/assets';
import { type CoinRowItem } from '@/__swaps__/types/search';
import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import ContextMenuButton from '@/components/native-context-menu/contextMenu';
import { Box, Column, Columns, HitSlop, Inline, Text } from '@/design-system';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { getBlockExplorer, openAddressInBlockExplorer, openTokenInBlockExplorer } from '@/features/network/utils/blockExplorer';
import { setClipboard } from '@/hooks/useClipboard';
import * as i18n from '@/languages';
import { determineFavoriteAddressAndChain, toggleFavorite } from '@/resources/favorites';
import { userAssetsActions } from '@/state/assets/userAssets';

export const COIN_ROW_WITH_PADDING_HEIGHT = 56;

interface InputCoinRowProps {
  height?: number;
  hideFavoriteButton?: never;
  isFavorite?: never;
  isSupportedChain?: never;
  onPress: (asset: ParsedSearchAsset | null) => void;
  output?: false | undefined;
  uniqueId?: never;
  uniqueIdOrAsset: UniqueId | ParsedSearchAsset;
  testID?: string;
}

type PartialAsset = Pick<
  CoinRowItem,
  'address' | 'chainId' | 'colors' | 'icon_url' | 'isVerified' | 'mainnetAddress' | 'name' | 'symbol' | 'uniqueId'
>;

interface OutputCoinRowProps extends PartialAsset {
  height?: number;
  hideFavoriteButton?: boolean;
  isFavorite: boolean;
  onPress: () => void;
  output: true;
  isSupportedChain: boolean;
  testID?: string;
  uniqueIdOrAsset?: never;
}

type CoinRowProps = InputCoinRowProps | OutputCoinRowProps;

export function CoinRow({
  height = COIN_ROW_WITH_PADDING_HEIGHT,
  hideFavoriteButton,
  isFavorite,
  isSupportedChain,
  onPress,
  output,
  uniqueIdOrAsset,
  testID,
  ...assetProps
}: CoinRowProps) {
  const inputAsset = output
    ? undefined
    : typeof uniqueIdOrAsset === 'string'
      ? userAssetsActions.getUserAsset(uniqueIdOrAsset)
      : uniqueIdOrAsset;
  const outputAsset = output ? (assetProps as PartialAsset) : undefined;

  const asset = output ? outputAsset : inputAsset;
  const { address, chainId, colors, icon_url, isVerified, mainnetAddress, name, symbol } = asset || {};

  const handleToggleFavorite = useCallback(() => {
    if (!address) return;

    const { addressToFetch, chainToFetchOn } = determineFavoriteAddressAndChain(address, mainnetAddress, chainId);
    toggleFavorite(addressToFetch, chainToFetchOn);
  }, [address, mainnetAddress, chainId]);

  const onPressHandler = useCallback(
    (event?: GestureResponderEvent) => {
      event?.stopPropagation();

      if (output) {
        return onPress();
      }

      return onPress(inputAsset || null);
    },
    [inputAsset, onPress, output]
  );

  if (!address || !chainId) return null;

  return (
    <CoinRowView
      height={height}
      testID={testID}
      output={!!output}
      name={name}
      subtitle={output ? symbol : `${inputAsset?.balance.display}`}
      balance={inputAsset?.native?.balance.display}
      onPress={onPressHandler}
      iconUrl={icon_url}
      chainId={chainId}
      symbol={symbol || ''}
      color={colors?.primary}
      address={address}
      isSupportedChain={isSupportedChain}
      isVerified={isVerified}
      isFavorite={isFavorite}
      hideFavoriteButton={hideFavoriteButton}
      onToggleFavorite={handleToggleFavorite}
    />
  );
}

export function CoinRowView({
  height = COIN_ROW_WITH_PADDING_HEIGHT,
  testID,
  output,
  name,
  subtitle,
  balance,
  onPress,
  iconUrl,
  chainId,
  symbol,
  color,
  address,
  isSupportedChain = false,
  isVerified,
  isFavorite,
  hideFavoriteButton,
  onToggleFavorite,
  explorerType,
}: {
  height?: number;
  testID?: string;
  output: boolean;
  name?: string;
  subtitle?: string;
  balance?: string;
  onPress: (event?: GestureResponderEvent) => void;
  iconUrl?: string;
  chainId: SupportedChainId;
  symbol: string;
  color?: string;
  address?: string;
  isSupportedChain?: boolean;
  isVerified?: boolean;
  isFavorite?: boolean;
  hideFavoriteButton?: boolean;
  onToggleFavorite?: () => void;
  explorerType?: 'address' | 'token';
}) {
  const favoritesIconColor = useMemo(() => {
    return isFavorite ? '#FFCB0F' : undefined;
  }, [isFavorite]);

  return (
    <Box testID={testID} style={{ height, width: '100%' }}>
      <Columns alignVertical="center">
        <Column>
          <ButtonPressAnimation onPress={onPress} scaleTo={0.95}>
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
                    isVerified={isVerified}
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
