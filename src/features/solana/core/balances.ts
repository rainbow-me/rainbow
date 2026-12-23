import BigNumber from 'bignumber.js';
import { z } from 'zod';

import { type SolanaAssetId } from '@/__swaps__/types/assets';
import { type SupportedCurrencyKey } from '@/features/currency/supportedCurrencies';
import { convertAmountToNativeDisplay, convertAmountToNativeDisplayWorklet } from '@/features/currency/utils/nativeDisplay';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { type SolanaAddress } from '@/features/solana/core/address';
import { type TokenColors } from '@/graphql/__generated__/metadata';
import { convertAmountToBalanceDisplay } from '@/helpers/utilities';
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
    // Proto3 omits numeric zero values.
    decimals: z.number().default(0),
    // Proto3 omits empty strings; restore the primary string expected by shared token metadata.
    colors: z.object({ primary: z.string().default(''), fallback: z.string().optional(), shadow: z.string().optional() }).optional(),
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
  address: SolanaAddress;
  chainId: typeof SOLANA_CHAIN_ID;
  isNativeAsset: boolean;
  name?: string;
  symbol?: string;
  icon_url?: string;
  colors?: TokenColors;
  relativeChange24h?: number;
  balance: { amount: string; display: string };
  native: {
    balance: { amount?: string; display: string };
    price?: { amount: number; display: string };
  };
  decimals: number;
};
export type SolanaBalances = {
  address: SolanaAddress;
  currency: SupportedCurrencyKey;
  balances: SolanaBalance[];
};

export function parseSolanaBalances(response: unknown, address: SolanaAddress, currency: SupportedCurrencyKey): SolanaBalances {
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
    const amount = new BigNumber(item.quantity).shiftedBy(-asset.decimals).toFixed();
    balances.push({
      assetId: asset.assetId,
      uniqueId,
      address: reference as SolanaAddress,
      chainId: SOLANA_CHAIN_ID,
      isNativeAsset: reference === NATIVE_SOL_ADDRESS,
      name: asset.name,
      symbol: asset.symbol,
      icon_url: asset.iconUrl,
      colors: asset.colors,
      relativeChange24h: asset.price?.relativeChange24h,
      balance: { amount, display: convertAmountToBalanceDisplay(amount, asset) },
      native: {
        balance: { amount: item.value, display: convertAmountToNativeDisplayWorklet(item.value ?? '0', currency) },
        price:
          asset.price?.value === undefined
            ? undefined
            : { amount: asset.price.value, display: convertAmountToNativeDisplay(asset.price.value, currency) },
      },
      decimals: asset.decimals,
    });
  }
  balances.sort(
    (a, b) => new BigNumber(b.native.balance.amount ?? -1).comparedTo(a.native.balance.amount ?? -1) || a.assetId.localeCompare(b.assetId)
  );
  return { address, currency, balances };
}
