import { formatNumber } from '@/helpers/strings';

const MISSING = '-';
const ORDER_SUFFIXES = ['', 'K', 'M', 'B', 'T'];

type IssuerStats = { priceUSD: number; volume24hUSD: number; marketCapUSD: number; holders: number };

export type IssuerFigures = { price: string; holders: string; tvl: string; volume: string };

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * One decimal, dropped when it is zero: 783_000 → "783K", 1_234_567 → "1.2M".
 * Rounds before picking the suffix, so 999_950 reads "1M" rather than "1000K".
 */
export function formatCompact(value: number): string {
  let scaled = value;
  let order = 0;
  while (order < ORDER_SUFFIXES.length - 1 && Math.abs(roundToTenth(scaled)) >= 1000) {
    scaled /= 1000;
    order += 1;
  }
  return `${roundToTenth(scaled)}${ORDER_SUFFIXES[order]}`;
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
