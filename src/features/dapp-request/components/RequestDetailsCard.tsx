import React, { useState } from 'react';

import Animated, { interpolate, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { FadedScrollCard } from '@/components/FadedScrollCard';
import {
  CARD_BORDER_WIDTH,
  CARD_ROW_HEIGHT,
  COLLAPSED_CARD_HEIGHT,
  EXPANDED_CARD_TOP_INSET,
  MAX_CARD_HEIGHT,
} from '@/components/Transactions/constants';
import { TransactionDetailsRow } from '@/components/Transactions/TransactionDetailsRow';
import { IconContainer } from '@/components/Transactions/TransactionIcons';
import { Box, Inline, Stack, Text } from '@/design-system';
import { type TextColor } from '@/design-system/color/palettes';
import { abbreviateAddress } from '@/features/address/core/formatAddress';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type ChainId } from '@/features/network/types/backendNetworks';
import * as i18n from '@/languages';
import ethereumUtils from '@/utils/ethereumUtils';
import { formatDate } from '@/utils/formatDate';

import { useSigningTarget } from '../ui/useSigningTarget';

interface RequestDetailsCardProps {
  chainId: ChainId;
  expandedCardBottomInset: number;
  isBalanceEnough: boolean | undefined;
  isLoading: boolean;
  callData?: string;
  noChanges: boolean;
  nonce: string | undefined;
  toAddress?: string;
}

export const RequestDetailsCard = ({
  chainId,
  expandedCardBottomInset,
  isBalanceEnough,
  isLoading,
  callData,
  noChanges,
  nonce,
  toAddress,
}: RequestDetailsCardProps) => {
  const target = useSigningTarget(chainId, toAddress, callData);
  const cardHeight = useSharedValue(COLLAPSED_CARD_HEIGHT);
  const contentHeight = useSharedValue(COLLAPSED_CARD_HEIGHT - CARD_BORDER_WIDTH * 2);
  const [isExpanded, setIsExpanded] = useState(false);

  const listStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      cardHeight.value,
      [
        COLLAPSED_CARD_HEIGHT,
        contentHeight.value + CARD_BORDER_WIDTH * 2 > MAX_CARD_HEIGHT ? MAX_CARD_HEIGHT : contentHeight.value + CARD_BORDER_WIDTH * 2,
      ],
      [0, 1]
    ),
  }));

  const collapsedTextColor: TextColor = isLoading ? 'labelQuaternary' : 'blue';

  // Hide DetailsCard if balance is insufficient once loaded
  if (!isLoading && isBalanceEnough === false) {
    return null;
  }

  return (
    <FadedScrollCard
      cardHeight={cardHeight}
      contentHeight={contentHeight}
      expandedCardBottomInset={expandedCardBottomInset}
      expandedCardTopInset={EXPANDED_CARD_TOP_INSET}
      isExpanded={isExpanded || noChanges}
      onPressCollapsedCard={isLoading ? undefined : () => setIsExpanded(true)}
    >
      <Stack space="24px">
        <Box justifyContent="center" height={{ custom: CARD_ROW_HEIGHT }} width="full">
          <Inline alignVertical="center" space="12px">
            <IconContainer>
              <Text align="center" color={isExpanded || noChanges ? 'label' : collapsedTextColor} size="icon 15px" weight="bold">
                􁙠
              </Text>
            </IconContainer>
            <Text color={isExpanded || noChanges ? 'label' : collapsedTextColor} size="17pt" weight="bold">
              {i18n.t(i18n.l.walletconnect.simulation.details_card.title)}
            </Text>
          </Inline>
        </Box>
        <Animated.View style={listStyle}>
          <Stack space="24px">
            <TransactionDetailsRow
              chainId={chainId}
              detailType="chain"
              value={useBackendNetworksStore.getState().getChainsLabel()[chainId]}
            />
            {target ? (
              <TransactionDetailsRow
                detailType={target.type}
                onPress={() => ethereumUtils.openAddressInBlockExplorer({ address: target.address, chainId })}
                value={target.name || abbreviateAddress(target.address, 4, 6)}
              />
            ) : null}
            {target?.method ? <TransactionDetailsRow detailType="function" value={target.method} /> : null}
            {target?.sourceCodeStatus ? (
              <TransactionDetailsRow detailType="sourceCodeVerification" value={target.sourceCodeStatus} />
            ) : null}
            {target?.createdAt ? <TransactionDetailsRow detailType="dateCreated" value={formatDate(target.createdAt)} /> : null}
            {nonce ? <TransactionDetailsRow detailType="nonce" value={nonce} /> : null}
          </Stack>
        </Animated.View>
      </Stack>
    </FadedScrollCard>
  );
};
