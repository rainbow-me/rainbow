import { createQueryStore } from '@storesjs/stores';
import { TOKEN_SEARCH_URL } from 'react-native-dotenv';

import { type SearchAsset } from '@/__swaps__/types/search';
import { ChainId } from '@/features/network/types/backendNetworks';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { time } from '@/framework/core/utils/time';
import { RainbowFetchClient } from '@/framework/data/http/rainbowFetch';
import { useSwapsStore } from '@/state/swaps/swapsStore';

import { parseTokenSearchResults } from './utils';

let tokenSearchHttp: RainbowFetchClient | undefined;

const getTokenSearchHttp = (): RainbowFetchClient => {
  const clientUrl = tokenSearchHttp?.baseURL;
  const baseUrl = TOKEN_SEARCH_URL;
  if (!tokenSearchHttp || clientUrl !== baseUrl) {
    tokenSearchHttp = new RainbowFetchClient({
      baseURL: baseUrl,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      timeout: time.seconds(30),
    });
  }
  return tokenSearchHttp;
};

export type PopularTokensParams = {
  chainId: ChainId;
};

async function popularTokensQueryFunction({ chainId }: PopularTokensParams, abortController: AbortController | null) {
  const url = `/v3/trending/swaps/${chainId}`;
  const tokenSearch = await getTokenSearchHttp().get<{ data: SearchAsset[] }>(url, { abortController });
  return parseTokenSearchResults(tokenSearch.data.data, chainId);
}

export const usePopularTokensStore = createQueryStore<SearchAsset[], PopularTokensParams>(
  {
    // Popular in Rainbow is disabled server-side (arc no longer serves this endpoint), so fetching is
    // disabled here too to avoid calling it needlessly. Left in place in case it's revisited later.
    enabled: false,
    fetcher: popularTokensQueryFunction,
    cacheTime: time.days(1),
    params: {
      chainId: $ => {
        const chainId = $(useSwapsStore).selectedOutputChainId;
        return isEvmChainId(chainId) ? chainId : ChainId.mainnet;
      },
    },
    staleTime: time.minutes(15),
  },

  { storageKey: 'popularInRainbow' }
);
