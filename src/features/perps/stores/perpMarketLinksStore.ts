import { createQueryStore } from '@storesjs/stores';

import { parsePerpMarketLinks, type GetPerpMarketsResponse, type PerpMarketLinks } from '@/features/perps/utils/perpMarketLinks';
import { time } from '@/framework/core/utils/time';
import { getPlatformClient } from '@/resources/platform/client';

type PerpMarketLinksParams = {
  symbol: string;
};

type PerpMarketLinksState = {
  currentSymbol: string;
  setSymbol: (symbol: string) => void;
  /** Reads `symbol`'s own cache entry, so a screen never shows another market's links */
  getLinks: (symbol: string) => PerpMarketLinks | null;
};

export async function fetchPerpMarketLinks(markets: readonly string[]): Promise<Record<string, PerpMarketLinks>> {
  const response = await getPlatformClient().get<GetPerpMarketsResponse>('/tokens/GetPerpMarkets', {
    params: { markets: markets.join(',') },
  });
  return parsePerpMarketLinks(response.data);
}

export const usePerpMarketLinksStore = createQueryStore<PerpMarketLinks | null, PerpMarketLinksParams, PerpMarketLinksState>(
  {
    fetcher: async ({ symbol }) => {
      if (!symbol) return null;
      const links = await fetchPerpMarketLinks([symbol]);
      return links[symbol] ?? null;
    },
    params: { symbol: ($, store) => $(store).currentSymbol },
    staleTime: time.minutes(30),
  },
  (set, get) => ({
    currentSymbol: '',
    setSymbol: (symbol: string) => {
      if (get().currentSymbol !== symbol) set({ currentSymbol: symbol });
    },
    getLinks: (symbol: string) => get().getData({ symbol }) ?? null,
  })
);
