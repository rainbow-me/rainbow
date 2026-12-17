import { address as solanaAddress } from '@solana/addresses';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { convertAmountAndPriceToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import { NATIVE_SOL_ADDRESS, WRAPPED_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { logger } from '@/logger';

import { parseSolanaBalances, solanaBalanceAccountId } from './balances';
import { SOLANA_MAINNET_CHAIN as chain } from './chainId';

vi.mock('@/logger', () => ({ logger: { error: vi.fn() }, RainbowError: Error }));
beforeEach(() => vi.clearAllMocks());

const address = solanaAddress('EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS');
const accountId = solanaBalanceAccountId(address);
const sol = {
  accountId,
  quantity: '3676013',
  value: '0',
  asset: {
    assetId: `${chain}/native:${NATIVE_SOL_ADDRESS}`,
    chainId: chain,
    decimals: 9,
  },
};
const usdc = {
  accountId,
  quantity: '179207',
  value: '0',
  asset: {
    assetId: `${chain}/token:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`,
    chainId: chain,
    decimals: 6,
  },
};
const response = (balances: unknown[] = [sol, usdc]) => ({ metadata: { success: true, currency: 'USD' }, result: { balances } });

describe('balances v2 boundary', () => {
  it.each([undefined, ''])('preserves backend labels (%s) without synthesizing native or known token labels', label => {
    const data = parseSolanaBalances(
      response([sol, usdc].map(item => ({ ...item, asset: { ...item.asset, name: label, symbol: label } }))),
      address,
      'USD'
    );
    expect(data.balances).toMatchObject([
      { name: label, symbol: label, balance: { amount: '0.003676013' }, decimals: 9, native: { balance: { amount: '0' } } },
      { name: label, symbol: label, balance: { amount: '0.179207' }, decimals: 6, native: { balance: { amount: '0' } } },
    ]);
  });
  it('uses backend metadata, direct token icons and priced balances', () => {
    const iconUrl = 'https://token-media.defined.fi/bonk.png';
    const data = parseSolanaBalances(
      response([
        {
          ...sol,
          value: '1.2699333673753511952',
          asset: {
            ...sol.asset,
            name: 'Solana',
            symbol: 'SOL',
            decimals: 9,
            iconUrl: 'https://token-media.defined.fi/sol.png',
            price: { value: 73.7896106781, relativeChange24h: 2.2169296146002506 },
          },
        },
        {
          ...usdc,
          quantity: '41560000000',
          value: '0.975437580837364',
          asset: {
            ...usdc.asset,
            assetId: `${chain}/token:DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`,
            name: 'Backend Bonk',
            symbol: 'BONK',
            decimals: 5,
            iconUrl,
            price: { value: 0.00000234705866419, relativeChange24h: -0.5812386644957772 },
          },
        },
      ]),
      address,
      'USD'
    );
    expect(data.balances[0]).toMatchObject({
      symbol: 'SOL',
      decimals: 9,
      native: { balance: { amount: '1.2699333673753511952' }, price: { amount: 73.7896106781 } },
      relativeChange24h: 2.2169296146002506,
    });
    expect(data.balances[1]).toMatchObject({
      name: 'Backend Bonk',
      symbol: 'BONK',
      balance: { amount: '415600' },
      native: { balance: { amount: '0.975437580837364' } },
      icon_url: iconUrl,
      relativeChange24h: -0.5812386644957772,
    });
  });
  it('keeps missing metadata optional and preserves a zero price change', () => {
    const data = parseSolanaBalances(
      response([
        { ...sol, asset: { ...sol.asset, iconUrl: '', price: { value: 0, relativeChange24h: 0 } } },
        { ...usdc, asset: { ...usdc.asset, price: null } },
      ]),
      address,
      'USD'
    );
    expect(data.balances[0]).toMatchObject({ icon_url: '', relativeChange24h: 0, native: { balance: { amount: '0' } } });
    expect(data.balances[1]).toMatchObject({ icon_url: undefined, relativeChange24h: undefined });
  });
  it.each([
    ['JPY', '100', '¥100'],
    ['USD', '0.000123', '$0.00'],
  ] as const)('uses the existing EVM balance format for %s %s', (currency, value, display) => {
    const data = parseSolanaBalances({ ...response([{ ...sol, value }]), metadata: { success: true, currency } }, address, currency);
    const evmDisplay = convertAmountAndPriceToNativeDisplay(1, value, currency).display;
    expect(evmDisplay).toBe(display);
    expect(data.balances[0].native.balance).toEqual({ amount: value, display: evmDisplay });
  });
  it.each(['2000000000', '0'])('retains backend unit price independently of quantity %s and capped valuation', quantity => {
    const data = parseSolanaBalances(
      response([{ ...sol, quantity, value: '1', asset: { ...sol.asset, price: { value: 73.7896106781 } } }]),
      address,
      'EUR'
    );
    expect(data.balances[0].native).toEqual({
      balance: { amount: '1', display: '€1.00' },
      price: { amount: 73.7896106781, display: '€73.79' },
    });
  });
  it.each([undefined, null, {}, { value: 0 }])('distinguishes missing unit price from zero: %j', price => {
    const data = parseSolanaBalances(response([{ ...sol, value: undefined, asset: { ...sol.asset, price } }]), address, 'USD');
    expect(data.balances[0].native).toMatchObject({
      balance: { amount: undefined },
      price: price?.value === undefined ? undefined : { amount: 0, display: '$0.00' },
    });
  });
  it('preserves exact quantities and individual valuations', () => {
    const data = parseSolanaBalances(
      response([
        { ...sol, quantity: '9007199254740993123', value: '0.1' },
        { ...usdc, value: '0.2' },
      ]),
      address,
      'USD'
    );
    expect(data.balances.find(b => b.assetId === sol.asset.assetId)).toMatchObject({
      balance: { amount: '9007199254.740993123' },
      native: { balance: { amount: '0.1' } },
    });
    expect(data.balances.find(b => b.assetId === usdc.asset.assetId)?.native.balance.amount).toBe('0.2');
  });
  it('requires response structure and field types', () => {
    expect(parseSolanaBalances({ metadata: { success: true, currency: 'USD' }, result: {} }, address, 'USD').balances).toEqual([]);
    for (const data of [
      undefined,
      { metadata: { success: true, currency: 'USD' } },
      { ...response(), metadata: { success: false, currency: 'USD' } },
      { ...response(), metadata: { success: true, currency: 123 } },
      { ...response(), errors: [123] },
      { ...response(), result: { balances: {} } },
    ])
      expect(() => parseSolanaBalances(data, address, 'USD')).toThrow();
    for (const item of [
      { ...sol, accountId: 123 },
      { ...sol, quantity: 123 },
      { ...sol, value: 123 },
      { ...sol, asset: { ...sol.asset, decimals: null } },
      { ...sol, asset: { ...sol.asset, decimals: '9' } },
      { ...sol, asset: { ...sol.asset, assetId: 123 } },
      { ...sol, asset: { ...sol.asset, price: { value: '1' } } },
    ])
      expect(() => parseSolanaBalances(response([item]), address, 'USD')).toThrow();
  });
  it('logs backend errors and still processes the supplied balances', () => {
    const data = { ...response(), result: { balances: [sol] }, errors: ['upstream unavailable'] };
    expect(parseSolanaBalances(data, address, 'USD').balances).toHaveLength(1);
    expect(logger.error).toHaveBeenCalledWith(expect.any(Error), {
      errors: data.errors,
    });
  });
  it('trusts backend identity, currency, and numeric values after checking their types', () => {
    const item = {
      ...sol,
      accountId: 'different-account',
      quantity: '-1',
      asset: { ...sol.asset, chainId: 'different-chain', assetId: `${chain}/other:backend-reference`, decimals: 256, price: { value: -1 } },
    };
    const data = parseSolanaBalances(response([item]), address, 'EUR');
    expect(data).toMatchObject({ address, currency: 'EUR' });
    expect(data.balances[0]).toMatchObject({ uniqueId: 'backend-reference_1399811149', balance: { amount: `-0.${'0'.repeat(255)}1` } });
  });
  it.each([
    [0, '1'],
    [6, '0.000001'],
    [9, '0.000000001'],
    [24, '0.000000000000000000000001'],
  ])('uses backend decimals %i for native and token balances', (decimals, amount) => {
    const data = parseSolanaBalances(
      response([sol, usdc].map(item => ({ ...item, quantity: '1', asset: { ...item.asset, decimals } }))),
      address,
      'USD'
    );
    expect(data.balances.map(balance => balance.balance.amount)).toEqual([amount, amount]);
  });
  it("keeps the full response when proto3 omits a token's zero decimals and empty metadata", () => {
    const token = {
      accountId,
      quantity: '123',
      asset: { assetId: `${chain}/token:${address}`, chainId: chain, colors: {}, price: {} },
    };
    const data = parseSolanaBalances(response([sol, token]), address, 'USD');

    expect(data.balances).toHaveLength(2);
    expect(data.balances.find(balance => balance.assetId === sol.asset.assetId)).toMatchObject({
      decimals: 9,
      balance: { amount: '0.003676013' },
    });
    expect(data.balances.find(balance => balance.assetId === token.asset.assetId)).toMatchObject({
      decimals: 0,
      balance: { amount: '123' },
      name: undefined,
      symbol: undefined,
      icon_url: undefined,
      colors: { primary: '' },
      relativeChange24h: undefined,
      native: { balance: { amount: undefined }, price: undefined },
    });
  });
  it('uses backend decimals and preserves missing labels, prices, and valuations', () => {
    const data = parseSolanaBalances(
      response([
        {
          ...usdc,
          value: undefined,
          asset: {
            assetId: `${chain}/token:${address}`,
            chainId: chain,
            decimals: 6,
          },
        },
      ]),
      address,
      'USD'
    );
    expect(data.balances[0]).toMatchObject({
      name: undefined,
      symbol: undefined,
      balance: { amount: '0.179207' },
      native: { balance: { amount: undefined } },
    });
  });
});

it('creates case-sensitive assetReference_chainId IDs while retaining native and wrapped SOL as different assets', () => {
  const wrapped = { ...sol, asset: { ...sol.asset, assetId: `${chain}/token:${WRAPPED_SOL_ADDRESS}`, decimals: 9 } };
  const result = parseSolanaBalances(response([sol, usdc, wrapped]), address, 'USD');
  const ids = result.balances.map(balance => balance.uniqueId);
  expect(ids).toContain(`${NATIVE_SOL_ADDRESS}_1399811149`);
  expect(ids).toContain('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v_1399811149');
  expect(ids).toContain(`${WRAPPED_SOL_ADDRESS}_1399811149`);
  expect(new Set(ids).size).toBe(3);
  expect(result.balances.find(asset => asset.address === NATIVE_SOL_ADDRESS)?.isNativeAsset).toBe(true);
  expect(result.balances.find(asset => asset.address === WRAPPED_SOL_ADDRESS)?.isNativeAsset).toBe(false);
  expect(result.balances).toContainEqual(
    expect.objectContaining({
      uniqueId: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v_1399811149',
      assetId: usdc.asset.assetId,
      address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      chainId: 1399811149,
      isNativeAsset: false,
    })
  );
});

it.each([
  ['1234123456789', '1234.123456789', '1,234.123 SOL'],
  ['1234', '0.000001234', '0.00000123 SOL'],
])('formats raw Solana quantity %s once while retaining its exact amount', (quantity, amount, display) => {
  const data = parseSolanaBalances(
    response([{ ...sol, quantity, value: '12.3456789', asset: { ...sol.asset, symbol: 'SOL' } }]),
    address,
    'EUR'
  );
  expect(data.balances[0]).toMatchObject({
    balance: { amount, display },
    native: { balance: { amount: '12.3456789', display: '€12.35' } },
  });
});

it.each([undefined, {}, { primary: '#9945FF', fallback: '#14F195', shadow: '#331155' }, { fallback: '#2775CA' }])(
  'preserves supplied backend colors %j without inventing token colors',
  colors => {
    const data = parseSolanaBalances(response([{ ...sol, asset: { ...sol.asset, colors } }]), address, 'USD');
    expect(data.balances[0].colors).toEqual(colors && { primary: '', ...colors });
  }
);

it.each([{ primary: 123 }, { fallback: false }, { shadow: [] }, 'purple'])('rejects malformed backend color metadata %j', colors => {
  expect(() => parseSolanaBalances(response([{ ...sol, asset: { ...sol.asset, colors } }]), address, 'USD')).toThrow();
});
