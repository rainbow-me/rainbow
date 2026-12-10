import React, { type ReactNode } from 'react';

import Animated, {
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { FadedScrollCard } from '@/components/FadedScrollCard';
import {
  CARD_BORDER_WIDTH,
  CARD_ROW_HEIGHT,
  COLLAPSED_CARD_HEIGHT,
  EXPANDED_CARD_TOP_INSET,
  MAX_CARD_HEIGHT,
  rotationConfig,
  timingConfig,
} from '@/components/Transactions/constants';
import { EventIcon, IconContainer } from '@/components/Transactions/TransactionIcons';
import type { EventType } from '@/components/Transactions/types';
import { Box, Inline, Stack, Text } from '@/design-system';
import type { TextColor } from '@/design-system/color/palettes';
import { backendNetworksActions } from '@/features/network/stores/backendNetworksStore';
import type { ChainId } from '@/features/network/types/backendNetworks';
import * as i18n from '@/languages';

/** The state shown on the signing card, including scanner warnings and insufficient funds. */
export type SimulationCardStatus =
  | 'approval'
  | 'loading'
  | 'insufficientBalance'
  | 'personalSign'
  | 'unavailable'
  | 'failed'
  | 'WARNING'
  | 'MALICIOUS'
  | 'empty'
  | 'result';

type Heading = { title: string; color: TextColor; icon?: EventType; message?: string };

const { titles, messages } = i18n.l.walletconnect.simulation.simulation_card;
const headings: Record<SimulationCardStatus, Heading> = {
  approval: { title: i18n.l.walletconnect.simulation.simulation_card.event_row.approval_details, color: 'label' },
  loading: { title: titles.simulating, color: 'label' },
  result: { title: titles.simulation_result, color: 'label' },
  empty: { title: messages.no_changes, color: 'labelQuaternary' },
  personalSign: { title: titles.simulation_unavailable, color: 'labelQuaternary', message: messages.unavailable_personal_sign },
  unavailable: { title: titles.simulation_unavailable, color: 'labelQuaternary', message: messages.tx_api_error },
  insufficientBalance: {
    title: titles.not_enough_native_balance,
    color: 'blue',
    icon: 'insufficientBalance',
    message: messages.need_more_native,
  },
  failed: { title: titles.likely_to_fail, color: 'red', icon: 'failed' },
  WARNING: { title: titles.proceed_carefully, color: 'orange', icon: 'WARNING', message: messages.warning },
  MALICIOUS: { title: titles.suspicious_transaction, color: 'red', icon: 'MALICIOUS', message: messages.malicious },
};

type Props = {
  status: SimulationCardStatus;
  failed?: boolean;
  nativeSymbol?: string;
  chainId: ChainId;
  expandedCardBottomInset: number;
  children?: ReactNode;
};

/**
 * Reveals the rows within the card's animated bounds. A scanner warning can accompany a simulation failure.
 */
export function RequestSimulationCard({ status, failed, nativeSymbol, chainId, expandedCardBottomInset, children }: Props) {
  const cardHeight = useSharedValue(COLLAPSED_CARD_HEIGHT);
  const contentHeight = useSharedValue(COLLAPSED_CARD_HEIGHT - CARD_BORDER_WIDTH * 2);
  const rotation = useSharedValue(0);

  const loading = status === 'loading';
  const expanded = !loading && status !== 'personalSign' && status !== 'empty';
  const shortfall = status === 'insufficientBalance';
  const heading = headings[status];
  const network =
    shortfall && nativeSymbol ? { symbol: nativeSymbol, network: backendNetworksActions.getChainsName()[chainId] } : undefined;

  const listStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      cardHeight.value,
      [COLLAPSED_CARD_HEIGHT, Math.min(MAX_CARD_HEIGHT, contentHeight.value + CARD_BORDER_WIDTH * 2)],
      [0, 1],
      'clamp'
    ),
  }));

  const spinnerStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  useAnimatedReaction(
    () => loading,
    (spinning, wasSpinning) => {
      if (spinning) {
        rotation.value = 0;
        rotation.value = withRepeat(withTiming(360, rotationConfig), -1);
      } else if (wasSpinning) {
        rotation.value = withTiming(rotation.value === 0 ? 0 : 360, timingConfig);
      }
    }
  );

  return (
    <FadedScrollCard
      cardHeight={cardHeight}
      contentHeight={contentHeight}
      expandedCardBottomInset={expandedCardBottomInset}
      expandedCardTopInset={EXPANDED_CARD_TOP_INSET}
      isExpanded={expanded}
    >
      <Stack space={failed || shortfall ? '16px' : '24px'}>
        <Box justifyContent="center" height={{ custom: CARD_ROW_HEIGHT }}>
          <Inline alignVertical="center" space="12px">
            {heading.icon ? (
              <EventIcon eventType={heading.icon} />
            ) : (
              <IconContainer>
                {status === 'empty' ? (
                  <Text align="center" color={heading.color} size="icon 17px" style={{ alignSelf: 'stretch' }} weight="bold">
                    􀻾
                  </Text>
                ) : (
                  <Animated.View style={spinnerStyle}>
                    <Text align="center" color={heading.color} size="icon 15px" weight="bold">
                      􀬨
                    </Text>
                  </Animated.View>
                )}
              </IconContainer>
            )}
            <Text color={heading.color} size="17pt" weight="bold">
              {i18n.t(heading.title, network)}
            </Text>
          </Inline>
        </Box>
        <Animated.View style={listStyle}>
          <Stack space="20px">
            {failed && !shortfall && (
              <Text color="labelQuaternary" size="13pt" weight="semibold">
                {i18n.t(messages.failed_to_simulate)}
              </Text>
            )}
            {heading.message && (
              <Text color="labelQuaternary" size="13pt" weight="semibold">
                {i18n.t(heading.message, network)}
              </Text>
            )}
            {children}
          </Stack>
        </Animated.View>
      </Stack>
    </FadedScrollCard>
  );
}
