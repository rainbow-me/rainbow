import { type createBaseStore } from '@storesjs/stores';
import { beforeEach, expect, it, vi } from 'vitest';

import { type Bar } from '@/features/charts/candlestick/types';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { useCandlestickStore } from '../candlestickStore';
import { useChartsStore } from '../chartsStore';
import { useCandlestickPrice } from './useCandlestickPrice';

vi.mock('../chartsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useChartsStore: createBaseStore(() => ({ token: null as { address: string; chainId: number } | null })) };
});
vi.mock('../candlestickStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return {
    useCandlestickStore: createBaseStore(() => ({ getData: () => undefined as { candles: Bar[] } | undefined, prices: {} })),
    getTokenId: (token: { address: string; chainId: number }) => `${token.address}:${token.chainId}`,
    calculatePercentChange: (candles: Bar[]) => (candles[candles.length - 1].c / candles[0].o - 1) * 100,
  };
});
const candles = useCandlestickStore as unknown as ReturnType<
  typeof createBaseStore<{
    getData: () => { candles: Bar[] } | undefined;
    prices: Record<string, { price: number; percentChange: number }>;
  }>
>;
const charts = useChartsStore as unknown as ReturnType<typeof createBaseStore<{ token: { address: string; chainId: number } | null }>>;
const address = NATIVE_SOL_ADDRESS;
const points = (price: number): Bar[] => [{ c: price, o: price, h: price, l: price, v: 1, t: 1 }];
beforeEach(() => {
  charts.setState({ token: { address, chainId: SOLANA_CHAIN_ID } });
  candles.setState({ getData: () => undefined, prices: { [`${address}:${SOLANA_CHAIN_ID}`]: { price: 100, percentChange: 2 } } });
});
it('uses the currency-matching candles instead of the legacy price map', () => {
  candles.setState({ getData: () => ({ candles: points(90) }) });
  expect(useCandlestickPrice.getState()?.price).toBe(90);
  candles.setState({ getData: () => undefined });
  expect(useCandlestickPrice.getState()).toBeUndefined();
  candles.setState({ getData: () => ({ candles: points(100) }) });
  expect(useCandlestickPrice.getState()?.price).toBe(100);
});
it('does not turn a successful empty candle response into a stale price', () => {
  candles.setState({ getData: () => ({ candles: [] }) });
  expect(useCandlestickPrice.getState()).toBeUndefined();
});
it('preserves the existing EVM price fallback', () => {
  charts.setState({ token: { address: 'eth', chainId: 1 } });
  candles.setState({ prices: { 'eth:1': { price: 2000, percentChange: 3 } } });
  expect(useCandlestickPrice.getState()).toEqual({ price: 2000, percentChange: 3 });
});
