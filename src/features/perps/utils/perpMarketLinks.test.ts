import { describe, expect, it } from 'vitest';

import { parsePerpMarketLinks, type GetPerpMarketsResponse } from '@/features/perps/utils/perpMarketLinks';

const NVDA_ADDRESS = '0xd0601ce157db5bdc3162bbac2a2c8af5320d9eec';
const nvidia = { name: 'NVIDIA Corporation', ticker: 'NVDA', iconUrl: 'https://example.com/nvda.png' };
const deployer = { dex: 'xyz', name: 'trade[XYZ]', iconUrl: 'https://example.com/xyz.png' };

describe('parsePerpMarketLinks', () => {
  it('keeps the markets of a partially failed batch and drops the failed and unknown ones', () => {
    // `GetPerpMarkets?markets=xyz:NVDA,BTC,xyz:GOLD,foo:BAR` as the gateway answered it
    const response = {
      metadata: { success: false },
      result: {
        'xyz:GOLD': { market: 'xyz:GOLD', deployer },
        'xyz:NVDA': {
          market: 'xyz:NVDA',
          deployer,
          underlyingAsset: nvidia,
          spotToken: { id: `${NVDA_ADDRESS}:4663`, address: NVDA_ADDRESS, chainId: 4663 },
        },
      },
      errors: ["invalid market 'BTC': must be 'dex:TICKER'"],
      notFound: ['foo:BAR'],
    };

    expect(parsePerpMarketLinks(response)).toEqual({
      'xyz:GOLD': { market: 'xyz:GOLD' },
      'xyz:NVDA': { market: 'xyz:NVDA', underlyingAsset: nvidia, spotToken: { address: NVDA_ADDRESS, chainId: 4663 } },
    });
  });

  it.each<[string, GetPerpMarketsResponse]>([
    ['no result', {}],
    ['a null result', { result: null }],
    ['a null market', { result: { 'xyz:NVDA': null } }],
  ])('returns no links for %s', (_, response) => {
    expect(parsePerpMarketLinks(response)).toEqual({});
  });

  it('keeps a core market (no dex prefix) the gateway returns links for', () => {
    expect(
      parsePerpMarketLinks({ result: { BTC: { market: 'BTC', underlyingAsset: { name: 'Bitcoin', ticker: 'BTC', iconUrl: '' } } } })
    ).toEqual({
      BTC: { market: 'BTC', underlyingAsset: { name: 'Bitcoin', ticker: 'BTC', iconUrl: '' } },
    });
  });

  const spot = { address: NVDA_ADDRESS, chainId: 4663 };

  it.each<[string, GetPerpMarketsResponse['result'], { underlying: boolean; spot: boolean }]>([
    [
      'an underlying asset without an icon',
      { m: { underlyingAsset: { name: 'NVIDIA Corporation', ticker: 'NVDA' } } },
      { underlying: true, spot: false },
    ],
    ['an underlying asset with an empty name', { m: { underlyingAsset: { ...nvidia, name: '' } } }, { underlying: false, spot: false }],
    ['an underlying asset with a blank name', { m: { underlyingAsset: { ...nvidia, name: '  ' } } }, { underlying: false, spot: false }],
    [
      'a spot token without an address',
      { m: { underlyingAsset: nvidia, spotToken: { chainId: 4663 } } },
      { underlying: true, spot: false },
    ],
    ['a spot token with an invalid address', { m: { spotToken: { address: 'NVDA', chainId: 4663 } } }, { underlying: false, spot: false }],
    [
      'a spot token with a string chain id',
      { m: { spotToken: { address: NVDA_ADDRESS, chainId: '4663' } } },
      { underlying: false, spot: false },
    ],
    ['a spot token with chain id 0', { m: { spotToken: { address: NVDA_ADDRESS, chainId: 0 } } }, { underlying: false, spot: false }],
    [
      'a spot token next to an invalid underlying asset',
      { m: { underlyingAsset: { name: '' }, spotToken: spot } },
      { underlying: false, spot: true },
    ],
  ])('%s', (_, result, expected) => {
    const links = parsePerpMarketLinks({ result })['m'];
    expect(links?.market).toBe('m');
    expect(!!links?.underlyingAsset).toBe(expected.underlying);
    expect(!!links?.spotToken).toBe(expected.spot);
  });
});
