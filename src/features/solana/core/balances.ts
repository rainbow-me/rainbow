import BigNumber from 'bignumber.js';
import { z } from 'zod';

import { type SolanaAssetId } from '@/__swaps__/types/assets';
import { type SolanaAddress } from '@/features/solana/core/address';
import { logger, RainbowError } from '@/logger';

import { SOLANA_CHAIN_ID, SOLANA_MAINNET_CHAIN } from './chainId';

const SOLANA_ASSET_ID_PREFIX = `${SOLANA_MAINNET_CHAIN}/`;

export function solanaBalanceAccountId(address: SolanaAddress): string {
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
  decimals: number;
  price?: number;
  value?: string;
};
export type SolanaBalances = {
  address: SolanaAddress;
  currency: string;
  balances: SolanaBalance[];
};

export function parseSolanaBalances(response: unknown, address: SolanaAddress, currency: string): SolanaBalances {
  const parsed = responseSchema.parse(response);
  if (parsed.result.failedQueries.length) throw new RainbowError('[solanaBalances]: Failed to fetch balances');
  if (parsed.errors.length) {
    logger.error(new RainbowError('[solanaBalances]: Failed to fetch some balances'), {
      errors: parsed.errors,
    });
  }
  const balances: SolanaBalance[] = [];
  for (const item of parsed.result.balances) {
    const { asset } = item;
    const [, reference] = asset.assetId.slice(SOLANA_ASSET_ID_PREFIX.length).split(':');
    const uniqueId = `${reference}_${SOLANA_CHAIN_ID}` as SolanaAssetId;
    const quantity = new BigNumber(item.quantity).shiftedBy(-asset.decimals).toFixed();
    balances.push({
      assetId: asset.assetId,
      uniqueId,
      name: asset.name,
      symbol: asset.symbol,
      iconUrl: asset.iconUrl,
      relativeChange24h: asset.price?.relativeChange24h,
      amount: quantity,
      decimals: asset.decimals,
      price: asset.price?.value,
      value: item.value,
    });
  }
  balances.sort((a, b) => new BigNumber(b.value ?? -1).comparedTo(a.value ?? -1) || a.assetId.localeCompare(b.assetId));
  return { address, currency, balances };
}
