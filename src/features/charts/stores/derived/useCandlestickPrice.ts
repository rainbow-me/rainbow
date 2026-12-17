import { createDerivedStore } from '@storesjs/stores';

import { type Price } from '@/features/charts/candlestick/types';
import { arePricesEqual } from '@/features/charts/candlestick/utils';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { calculatePercentChange, getTokenId, useCandlestickStore } from '../candlestickStore';
import { useChartsStore } from '../chartsStore';

type CandlestickPrice = Pick<Price, 'percentChange' | 'price'>;

export const useCandlestickPrice = createDerivedStore<CandlestickPrice | undefined>(
  $ => {
    const token = $(useChartsStore).token;
    const candles = $(useCandlestickStore, state => state.getData()?.candles);
    const price = $(useCandlestickStore, state => (token ? state.prices[getTokenId(token)]?.price : undefined));

    // The legacy price map has no currency key; Solana reads the matching query snapshot.
    if (token && typeof token !== 'string' && token.chainId === SOLANA_CHAIN_ID) {
      return candles?.length ? { price: candles[candles.length - 1].c, percentChange: calculatePercentChange(candles) } : undefined;
    }
    if (!token || !price) return undefined;
    if (!candles) return useCandlestickStore.getState().prices[getTokenId(token)];

    return { percentChange: calculatePercentChange(candles), price };
  },

  { equalityFn: arePricesEqual, lockDependencies: true }
);
