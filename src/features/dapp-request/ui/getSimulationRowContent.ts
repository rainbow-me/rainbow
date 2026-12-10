import BigNumber from 'bignumber.js';

import { abbreviateAddress } from '@/features/address/core/formatAddress';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { convertAmountAndPriceToNativeDisplay, convertAmountToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import type { Amount, Effect } from '@/features/simulation/types';
import { time } from '@/framework/core/utils/time';
import { addCommasToNumber } from '@/framework/ui/utils/addCommasToNumber';
import { TransactionAssetType } from '@/graphql/__generated__/metadataPOST';
import * as i18n from '@/languages';

import type { MessageEffect } from '../data/scanMessage';
import type { AssetDetails } from '../data/simulationAssets';
import { formatApprovalExpiry } from './formatApprovalExpiry';
import { formatTransferAmount } from './formatTransferAmount';

type Approval = Extract<Effect, { spender: string | null }>;

/** Text for a single wallet effect, with optional details disclosed when the row is tapped. */
export type RowContent = {
  type: 'send' | 'receive' | 'approve' | 'revoke' | 'unavailable';
  label: string;
  action?: string;
  fiatValue?: string;
  expiryBadge?: string;
  details?: () => string;
};

const labels = i18n.l.walletconnect.simulation.simulation_card.event_row;

/**
 * Describes the wallet effect in the signing row. Approval rows show the resulting
 * permission; tapping one discloses its contract, spender and exact expiry when known.
 */
export function getSimulationRowContent(
  effect: Effect,
  currency: NativeCurrencyKey,
  metadata: AssetDetails,
  contractName?: string
): RowContent {
  if ('spender' in effect) return getApprovalRow(effect, metadata.name, contractName);

  const asset = metadata.name || effect.asset.label;
  if (effect.action === 'unavailable') return { type: 'unavailable', label: i18n.t(labels.balance_unavailable, { asset }) };

  const { quantity } = effect;
  if (quantity.unit === 'base' || effect.asset.kind === 'nft') {
    return { type: effect.action, label: `${formatQuantity(quantity)} ${asset}` };
  }

  const amount = formatTransferAmount(quantity.value, currency, metadata.price);
  return {
    type: effect.action,
    label: `${amount} ${asset}`,
    fiatValue: metadata.price ? convertAmountAndPriceToNativeDisplay(quantity.value, metadata.price, currency, true).display : undefined,
  };
}

/**
 * Scales raw scanner quantities; only transfer amounts may be rounded.
 */
export function getMessageRowContent(
  { amount, asset, eventType, valueInCurrency }: MessageEffect,
  currency: NativeCurrencyKey
): RowContent {
  const name =
    asset.type === TransactionAssetType.Nft
      ? asset.name || asset.symbol || (Number(amount) > 1 ? 'NFTs' : 'NFT')
      : asset.symbol || asset.name;
  let quantity: string;
  if (amount === 'UNLIMITED') {
    quantity = i18n.t(labels.unlimited);
  } else {
    const value = new BigNumber(amount).shiftedBy(-asset.decimals);
    const unitPrice = valueInCurrency ? valueInCurrency / value.toNumber() : undefined;
    quantity = eventType === 'approve' ? value.toFormat() : formatTransferAmount(value, currency, unitPrice);
  }
  return {
    type: eventType,
    label: name ? `${quantity} ${name}` : quantity,
    fiatValue: valueInCurrency ? convertAmountToNativeDisplay(valueInCurrency, currency) : undefined,
  };
}

/**
 * Formats the spending limit and disclosure identically for signed and transacted approvals.
 */
export function getApprovalRow(effect: Approval, name?: string, contractName?: string): RowContent {
  const asset = name || effect.asset.label;
  const unnamedCollection = effect.asset.kind === 'collection' && asset === effect.asset.address;
  const label = unnamedCollection ? contractName || abbreviateAddress(effect.asset.address, 4, 6) : asset;

  const details = () => describeApproval(effect);

  if (effect.action === 'unavailable') {
    return {
      type: 'unavailable',
      action: i18n.t(labels.approval_details),
      label: i18n.t(labels.approval_unavailable, { asset: label }),
      details,
    };
  }
  if (effect.action === 'revoke') return { type: 'revoke', label, details };

  const limit =
    effect.quantity === 'all' ? i18n.t(labels.all_collection_nfts, { collection: label }) : `${formatQuantity(effect.quantity)} ${label}`;
  const expiryBadge = 'expiresAt' in effect && effect.expiresAt !== null ? formatApprovalExpiry(effect.expiresAt) : undefined;

  return {
    type: 'approve',
    action: effect.action === 'reduceApproval' ? i18n.t(labels.reduce_approval_to) : undefined,
    label: limit,
    expiryBadge,
    details,
  };
}

function describeApproval(effect: Approval): string {
  const lines: string[] = [];
  if ('quantity' in effect) {
    const limit = effect.quantity === 'all' ? i18n.t(labels.all_nfts) : `${formatQuantity(effect.quantity)} ${effect.asset.label}`;
    lines.push(limit);
    if ('expiresAt' in effect && effect.expiresAt !== null) {
      const date = new Date(time.seconds(effect.expiresAt));
      const expiry = Number.isNaN(date.getTime())
        ? i18n.t(labels.distant_expiry, { timestamp: String(effect.expiresAt) })
        : date.toLocaleString(i18n.getDateFnsLocale().code, { timeZoneName: 'short' });
      lines.push(i18n.t(labels.expires, { date: expiry }));
    }
    lines.push('');
  } else if (effect.asset.kind === 'nft') {
    lines.push(`NFT #${effect.asset.tokenId}`);
  }

  lines.push(
    i18n.t(effect.asset.kind === 'collection' ? labels.collection_contract : labels.token_contract, { address: effect.asset.address })
  );
  if (effect.spender) {
    lines.push(i18n.t('via' in effect ? labels.spender_via_permit : labels.spender, { address: effect.spender }));
  }
  return lines.join('\n');
}

function formatQuantity(quantity: Amount | 'unlimited'): string {
  if (quantity === 'unlimited') return i18n.t(labels.unlimited);

  const amount = addCommasToNumber(quantity.value, '0');
  return quantity.unit === 'base' ? i18n.t(labels.base_units, { amount }) : amount;
}
