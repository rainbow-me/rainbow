import BigNumber from 'bignumber.js';
import { z } from 'zod';

import { type SolanaAssetId } from '@/__swaps__/types/assets';
import { logger, RainbowError } from '@/logger';

import { SOLANA_CHAIN_ID, SOLANA_MAINNET_CHAIN } from './chainId';

export function solanaBalanceAccountId(address: string): string {
  return `${SOLANA_MAINNET_CHAIN}:${address}`;
}

const balanceSchema = z.object({
  accountId: z.string(),
  quantity: z.string(),
  value: z.string().optional(),
  asset: z.object({
    assetId: z.string(),
    chainId: z.string(),
    name: z.string().optional(),
    symbol: z.string().optional(),
    iconUrl: z.string().optional(),
    decimals: z.number(),
    price: z
      .object({
        value: z.number().optional(),
        relativeChange24h: z.number().optional(),
      })
      .nullish(),
  }),
});

// Only the fields this milestone consumes; the experimental asset shape will change.
const responseSchema = z.object({
  metadata: z.object({ success: z.literal(true), currency: z.string() }),
  result: z.object({
    balances: z.array(balanceSchema).default([]),
    failedQueries: z.array(z.object({ accountId: z.string() })).default([]),
  }),
  errors: z.array(z.string()).default([]),
});

export type SolanaBalance = {
  assetId: string;
  uniqueId: SolanaAssetId;
  name?: string;
  symbol?: string;
  iconUrl?: string;
  relativeChange24h?: number;
  amount: string;
  value: string | null;
};
export type SolanaBalances = {
  address: string;
  currency: string;
  balances: SolanaBalance[];
  total: string;
};

export function parseSolanaBalances(response: unknown, address: string, currency: string): SolanaBalances {
  const parsed = responseSchema.parse(response);
  if (parsed.result.failedQueries.length || parsed.errors.length) {
    logger.error(new RainbowError('[solanaBalances]: Failed to fetch some balances'), {
      errors: parsed.errors,
      failedQueries: parsed.result.failedQueries,
    });
  }
  const balances: SolanaBalance[] = [];
  let total = new BigNumber(0);
  for (const item of parsed.result.balances) {
    const { asset } = item;
    const prefix = `${SOLANA_MAINNET_CHAIN}/`;
    const [, reference] = asset.assetId.slice(prefix.length).split(':');
    const uniqueId = `${reference}_${SOLANA_CHAIN_ID}` as SolanaAssetId;
    const quantity = new BigNumber(item.quantity);
    // A zero value without a price is the backend's missing-price placeholder, not a valuation.
    const value = item.value !== undefined && (new BigNumber(item.value).gt(0) || (asset.price?.value ?? 0) > 0) ? item.value : null;
    if (value !== null) total = total.plus(value);
    balances.push({
      assetId: asset.assetId,
      uniqueId,
      name: asset.name,
      symbol: asset.symbol,
      iconUrl: asset.iconUrl,
      relativeChange24h: asset.price?.relativeChange24h,
      amount: quantity.shiftedBy(-asset.decimals).toFixed(),
      value,
    });
  }
  balances.sort((a, b) => new BigNumber(b.value ?? -1).comparedTo(a.value ?? -1) || a.assetId.localeCompare(b.assetId));
  return { address, currency, balances, total: total.toFixed() };
}
