import React from 'react';

import { infoForEventType } from '@/components/Transactions/constants';
import { EventIcon } from '@/components/Transactions/TransactionIcons';
import { Box, Text } from '@/design-system';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { convertAmountAndPriceToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import * as i18n from '@/languages';

import type { SimulationRow as Row } from '../data/simulationAssets';
import { SimulationEffectIcon } from './SimulationEffectIcon';

/** Displays a net wallet change, keeping permission limits distinct from transfers. */
export function SimulationRow({ row: { effect, name, icon, price }, currency }: { row: Row; currency: NativeCurrencyKey }) {
  const labels = i18n.l.walletconnect.simulation.simulation_card.event_row;
  const { asset } = effect;
  const isNft = asset.kind === 'nft' || asset.kind === 'collection';
  const label = name || (asset.kind === 'nft' ? `NFT #${asset.tokenId}` : asset.label);

  if (effect.action === 'unavailable') {
    return (
      <Text color="labelTertiary" numberOfLines={1} size="15pt" weight="semibold">
        {i18n.t(effect.subject === 'approval' ? labels.approval_unavailable : labels.balance_unavailable, { asset: label })}
      </Text>
    );
  }

  const type = effect.action === 'reduceApproval' ? 'approve' : effect.action;
  const info = infoForEventType[type];
  const action = effect.action === 'reduceApproval' ? i18n.t(labels.reduce_approval_to) : info.label;
  const quantity = effect.action === 'revoke' ? undefined : effect.quantity;
  const amount =
    typeof quantity === 'string'
      ? i18n.t(labels[quantity])
      : quantity?.unit === 'base'
        ? i18n.t(labels.base_units, { amount: quantity.value })
        : quantity?.value;
  const value =
    (effect.action === 'send' || effect.action === 'receive') && effect.quantity.unit === 'token' && price
      ? convertAmountAndPriceToNativeDisplay(effect.quantity.value, price, currency, true).display
      : undefined;

  return (
    <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={12}>
      <Box flexDirection="row" alignItems="center" gap={8}>
        <EventIcon eventType={type} />
        <Text color="label" numberOfLines={1} size="17pt" weight="bold">
          {action}
        </Text>
        {value ? (
          <Text color="labelQuaternary" numberOfLines={1} size="13pt" weight="bold">
            {value}
          </Text>
        ) : null}
      </Box>
      <Box flexDirection="row" alignItems="center" flexShrink={1} gap={6}>
        {icon ? <SimulationEffectIcon url={icon} nft={isNft} /> : null}
        <Box flexShrink={1}>
          <Text align="right" color={info.textColor} numberOfLines={1} size="17pt" weight="bold">
            {info.amountPrefix}
            {amount ? `${amount} ` : ''}
            {label}
          </Text>
        </Box>
      </Box>
    </Box>
  );
}
