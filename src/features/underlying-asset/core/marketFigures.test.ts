import { describe, expect, it } from 'vitest';

import { formatCompact, formatIssuerFigures } from './marketFigures';

describe('formatCompact', () => {
  it.each([
    [0, '0'],
    [127, '127'],
    [9.94, '9.9'],
    [9.96, '10'],
    [99.94, '100'],
    [999.4, '999'],
    [999.5, '1K'],
    [1_000, '1K'],
    [9_999, '10K'],
    [43_110, '43K'],
    [431_100, '431K'],
    [783_000, '783K'],
    [999_950, '1M'],
    [1_234_567, '1.2M'],
    [999_950_000, '1B'],
    [5_000_000_000_000_000, '5000T'],
  ])('%d → %s', (value, expected) => {
    expect(formatCompact(value)).toBe(expected);
  });
});

describe('formatIssuerFigures', () => {
  const stats = { priceUSD: 128.954981061, holders: 200_502, marketCapUSD: 18_563_037, volume24hUSD: 16_001_215 };

  it('formats price, holders, TVL from the fully diluted value, and 24h volume', () => {
    expect(formatIssuerFigures(stats)).toEqual({ price: '$128.95', holders: '201K', tvl: '$19M', volume: '$16M' });
  });

  it('shows a dash for every figure when there are no stats', () => {
    const allMissing = { price: '-', holders: '-', tvl: '-', volume: '-' };
    expect(formatIssuerFigures(null)).toEqual(allMissing);
    expect(formatIssuerFigures(undefined)).toEqual(allMissing);
  });

  it('shows a dash only for the figures that are not finite numbers', () => {
    expect(formatIssuerFigures({ ...stats, marketCapUSD: NaN, volume24hUSD: Infinity })).toEqual({
      price: '$128.95',
      holders: '201K',
      tvl: '-',
      volume: '-',
    });
  });
});
