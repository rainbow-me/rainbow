import { createQueryStore } from '@storesjs/stores';

import { parsePerpMarketLinks, type GetPerpMarketsResponse, type PerpMarketLinks } from '@/features/perps/utils/perpMarketLinks';
import { time } from '@/framework/core/utils/time';
import { RainbowFetchError } from '@/framework/data/http/rainbowFetch';
import { getPlatformClient } from '@/resources/platform/client';

function isClientError(error: unknown): boolean {
  const status = error instanceof RainbowFetchError ? error.response?.status : undefined;
  return status !== undefined && status >= 400 && status < 500;
}

type PerpMarketLinksParams = {
  symbol: string;
};

type PerpMarketLinksState = {
  currentSymbol: string;
  setSymbol: (symbol: string) => void;
  /** Reads `symbol`'s own cache entry, so a screen never shows another market's links */
  getLinks: (symbol: string) => PerpMarketLinks | null;
};

export const usePerpMarketLinksStore = createQueryStore<PerpMarketLinks | null, PerpMarketLinksParams, PerpMarketLinksState>(
  {
    fetcher: async ({ symbol }) => {
      if (!symbol) return null;
      try {
        const response = await getPlatformClient().get<GetPerpMarketsResponse>('/tokens/GetPerpMarkets', { params: { markets: symbol } });
        return parsePerpMarketLinks(response.data)[symbol] ?? null;
      } catch (error) {
        // The gateway rejects a batch of only invalid markets (e.g. unprefixed core markets) with a 4xx: no links, not a failure
        if (isClientError(error)) return null;
        throw error;
      }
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
