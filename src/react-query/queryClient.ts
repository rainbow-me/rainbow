import { QueryCache, QueryClient } from '@tanstack/react-query';
import { type PersistedClient, type Persister, type PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { debounce } from 'lodash';

import { time } from '@/framework/core/utils/time';
import { logger, RainbowError } from '@/logger';
import { queryStorage, REACT_QUERY_STORAGE_ID } from '@/storage/legacy';

class MMKVPersister implements Persister {
  private static readonly throttleMs = time.seconds(8);

  private throttledPersist = debounce(
    (persistedClient: PersistedClient) => {
      queryStorage.set([REACT_QUERY_STORAGE_ID], persistedClient);
    },
    MMKVPersister.throttleMs,
    { leading: false, trailing: true, maxWait: MMKVPersister.throttleMs }
  );

  persistClient(persistedClient: PersistedClient): void {
    this.throttledPersist(persistedClient);
  }

  async restoreClient(): Promise<PersistedClient | undefined> {
    return await queryStorage.get([REACT_QUERY_STORAGE_ID]);
  }

  removeClient(): void {
    queryStorage.remove([REACT_QUERY_STORAGE_ID]);
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (e, query) => {
      /**
       * The error that bubbles up from failed arc requests is not useful: (Error: There was an error with the request.)
       * This only works for arc request errors
       */
      const queryError = query.state.error as { responseBody?: { errors?: { message: string }[] } };
      if (queryError?.responseBody?.errors?.length) {
        const errorMessage = queryError.responseBody.errors[0].message;
        const error = new RainbowError(`[React Query Error]: ${errorMessage}`, e);
        logger.error(error, {
          queryKey: query.queryKey,
        });
      }
    },
  }),
  defaultOptions: {
    queries: {
      cacheTime: time.minutes(5),
      staleTime: time.minutes(2),
    },
  },
});

// Retain Activity through inactivity and hydration; persisted snapshots still expire via maxAge.
queryClient.setQueryDefaults([{}, 'consolidatedTransactions'], { cacheTime: Infinity });

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  dehydrateOptions: {
    shouldDehydrateQuery: query => Boolean(query.cacheTime !== 0 && (query.queryKey[2] as { persisterVersion?: number })?.persisterVersion),
  },
  maxAge: time.weeks(4),
  buster: '2',
  persister: new MMKVPersister(),
};
