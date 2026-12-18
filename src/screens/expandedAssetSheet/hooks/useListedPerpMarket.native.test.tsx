import React, { act, type ReactElement } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, expect, it, vi } from 'vitest';

import { useListedPerpMarket } from './useListedPerpMarket';

type Markets = Record<string, { symbol: string }>;

const fetchMarkets = vi.hoisted(() => vi.fn<() => Promise<Markets>>());

// A real query store, so the test covers how the hook subscribes to one
vi.mock('@/features/perps/stores/hyperliquidMarketsStore', async () => {
  const { createQueryStore } = await import('@storesjs/stores');
  return {
    useHyperliquidMarketsStore: createQueryStore<Markets, never, { markets: Markets; getMarket: (symbol: string) => Markets[string] }>(
      { fetcher: fetchMarkets, setData: ({ data, set }) => set({ markets: data }) },
      (_, get) => ({ markets: {}, getMarket: symbol => get().markets[symbol] })
    ),
  };
});

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');

let market: ReturnType<typeof useListedPerpMarket>;

function Consumer({ symbol }: { symbol: string | undefined }) {
  market = useListedPerpMarket(symbol);
  return null;
}

function render(element: ReactElement): void {
  act(() => renderer.render(element, 111, undefined, undefined));
}

afterEach(() => act(() => renderer.unmountComponentAtNode(111)));

it('fetches the markets only once there is a symbol, and returns the market when they load', async () => {
  const { promise, resolve } = Promise.withResolvers<Markets>();
  fetchMarkets.mockReturnValue(promise);

  render(<Consumer symbol={undefined} />);
  expect(fetchMarkets).not.toHaveBeenCalled();

  render(<Consumer symbol="xyz:MU" />);
  expect(fetchMarkets).toHaveBeenCalledTimes(1);
  expect(market).toBeUndefined();

  await act(async () => resolve({ 'xyz:MU': { symbol: 'xyz:MU' } }));
  expect(market).toEqual({ symbol: 'xyz:MU' });
});
