import { formatNumber } from '@/helpers/strings';

const MISSING = '-';
const ORDER_SUFFIXES = ['', 'K', 'M', 'B', 'T'];

type IssuerStats = { priceUSD: number; volume24hUSD: number; marketCapUSD: number; holders: number };

export type IssuerFigures = { price: string; holders: string; tvl: string; volume: string };

/** Whole numbers from 10 up, so a card's figures fit one row on a 402pt-wide phone */
function roundCompact(value: number): number {
  return Math.abs(value) >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
}

/**
 * One decimal only below 10: 1_234_567 → "1.2M", 18_563_037 → "19M", 200_502 → "201K".
 * Rounds before picking the suffix, so 999_950 reads "1M" rather than "1000K".
 */
export function formatCompact(value: number): string {
  let scaled = value;
  let order = 0;
  while (order < ORDER_SUFFIXES.length - 1 && Math.abs(roundCompact(scaled)) >= 1000) {
    scaled /= 1000;
    order += 1;
  }
  return `${roundCompact(scaled)}${ORDER_SUFFIXES[order]}`;
}

function formatCompactUsd(value: number): string {
  return `$${formatCompact(value)}`;
}

function figure(value: number | undefined, format: (value: number) => string): string {
  return value !== undefined && Number.isFinite(value) ? format(value) : MISSING;
}

export function formatUsdFigure(value: number): string {
  return figure(value, formatCompactUsd);
}

/** TVL is the fully diluted value (`marketCapUSD`), which the backend defines as this sheet's TVL */
export function formatIssuerFigures(stats: IssuerStats | null | undefined): IssuerFigures {
  return {
    price: figure(stats?.priceUSD, price => formatNumber(price, { style: '$', decimals: 2 })),
    holders: figure(stats?.holders, formatCompact),
    tvl: figure(stats?.marketCapUSD, formatCompactUsd),
    volume: figure(stats?.volume24hUSD, formatCompactUsd),
  };
}
