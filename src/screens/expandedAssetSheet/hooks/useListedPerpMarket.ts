import { useCallback, useSyncExternalStore } from 'react';

import { useHyperliquidMarketsStore } from '@/features/perps/stores/hyperliquidMarketsStore';
import { type PerpMarket } from '@/features/perps/types';

const noop = () => undefined;
const subscribeToNothing = () => noop;

/**
 * The Hyperliquid market for `symbol`, if listed.
 * Subscribes only when there is a symbol, because subscribing to the markets store fetches every market.
 */
export function useListedPerpMarket(symbol: string | undefined): PerpMarket | undefined {
  const getMarket = useCallback(() => (symbol ? useHyperliquidMarketsStore.getState().getMarket(symbol) : undefined), [symbol]);
  return useSyncExternalStore(symbol ? useHyperliquidMarketsStore.subscribe : subscribeToNothing, getMarket);
}
