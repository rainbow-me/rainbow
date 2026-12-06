import React, { type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import Animated, { FadeIn, FadeOut, LayoutAnimationConfig } from 'react-native-reanimated';

import { TIMING_CONFIGS } from '@/components/animations/animationConfigs';
import { InlineBadge } from '@/components/InlineBadge';
import { infoForEventType } from '@/components/Transactions/constants';
import { EventIcon } from '@/components/Transactions/TransactionIcons';
import { Box, Inline, Text } from '@/design-system';
import type { NativeCurrencyKey } from '@/features/currency/types';

import type { SimulationRow as Row } from '../data/simulationAssets';
import { getSimulationRowContent, type RowContent } from './getSimulationRowContent';
import { SIMULATION_ICON_SIZE, SimulationEffectIcon } from './SimulationEffectIcon';

const { duration, easing } = TIMING_CONFIGS.slowerFadeConfig;
const fadeIn = FadeIn.duration(duration).easing(easing);
const fadeOut = FadeOut.duration(duration).easing(easing);

const styles = StyleSheet.create({
  expiryBadge: { top: 1, marginVertical: -6, paddingLeft: 6, paddingRight: 5 },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    width: SIMULATION_ICON_SIZE,
    height: SIMULATION_ICON_SIZE,
    marginVertical: -6,
    borderRadius: SIMULATION_ICON_SIZE / 2,
    overflow: 'hidden',
  },
  nftSlot: { borderRadius: 4 },
  assetLabel: { flexShrink: 1 },
});

/**
 * Displays the simulated wallet effect with optional approval details on press.
 */
export function SimulationRow({
  row: { effect, useDetails },
  currency,
  contractName,
}: {
  row: Row;
  currency: NativeCurrencyKey;
  contractName?: string;
}) {
  const metadata = useDetails();
  const content = getSimulationRowContent(effect, currency, metadata, contractName);
  const nft = effect.asset.kind === 'nft' || effect.asset.kind === 'collection';
  const icon = metadata.icon ? <SimulationEffectIcon url={metadata.icon} /> : null;
  return <EffectRow content={content} nft={nft} icon={icon} />;
}

/**
 * Keeps labels, artwork and disclosure in the same positions for scanned messages and local transactions.
 */
export function EffectRow({ content, nft, icon }: { content: RowContent; nft: boolean; icon: ReactNode }) {
  const info = infoForEventType[content.type];
  const title = content.action ?? info?.label;

  const body =
    content.type === 'unavailable' ? (
      <Animated.View key={content.label} entering={fadeIn} exiting={fadeOut}>
        <Text color="labelTertiary" numberOfLines={1} size="15pt" weight="semibold">
          {content.label}
        </Text>
      </Animated.View>
    ) : (
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={12}>
        <Inline alignVertical="center" space="12px" wrap={false}>
          <EventIcon eventType={content.type} />
          <Box flexDirection="row" alignItems={content.expiryBadge ? 'center' : 'flex-end'} gap={6}>
            <Text color="label" numberOfLines={1} size="17pt" weight="bold">
              {title}
            </Text>
            {content.fiatValue ? (
              <Animated.View entering={fadeIn}>
                <Text color="labelQuaternary" numberOfLines={1} size="13pt" weight="bold">
                  {content.fiatValue}
                </Text>
              </Animated.View>
            ) : null}
            {content.expiryBadge ? <InlineBadge style={styles.expiryBadge}>{content.expiryBadge}</InlineBadge> : null}
          </Box>
        </Inline>
        <Box flexDirection="row" alignItems="center" flexShrink={1} gap={6}>
          <View style={nft ? [styles.iconSlot, styles.nftSlot] : styles.iconSlot}>
            {icon ? <Animated.View entering={fadeIn}>{icon}</Animated.View> : null}
          </View>
          <Animated.View key={content.label} entering={fadeIn} exiting={fadeOut} style={styles.assetLabel}>
            <Text color={info.textColor} numberOfLines={1} size="17pt" weight="bold">
              {info.amountPrefix + content.label}
            </Text>
          </Animated.View>
        </Box>
      </Box>
    );

  const details = content.details;
  return (
    <LayoutAnimationConfig skipEntering skipExiting>
      {details ? (
        <Pressable accessibilityRole="button" onPress={() => Alert.alert(title, details())}>
          {body}
        </Pressable>
      ) : (
        body
      )}
    </LayoutAnimationConfig>
  );
}
