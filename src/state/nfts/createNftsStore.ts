import { createQueryStore, getQueryKey, shallowEqual, type SetDataParams } from '@storesjs/stores';

import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { time } from '@/framework/core/utils/time';
import { arcClient } from '@/graphql';
import { parseUniqueAsset } from '@/resources/nfts/utils';

import { NFTS_PAGE_SIZE, NFTS_STALE_TIME } from './constants';
import { type CollectionNfts, type CollectionPage, type NftParams, type NftResponse, type NftsState, type NftsStoreType } from './types';

// ============ Query Keys and Limits ========================================== //

const MAX_OPEN_COLLECTIONS = 20;
const FIRST_PAGE = { request: { type: 'page', pageKey: null } } as const;
const FIRST_PAGE_KEY = getQueryKey(FIRST_PAGE);

// ============ Account NFT Store ============================================== //

/**
 * Loads collection summaries and owned NFTs for one wallet. Addressed edits to an
 * inactive wallet use a disabled instance and do not start a request.
 */
export function createNftsStore(address: string, enabled = !!address): NftsStoreType {
  let appending: Promise<NftResponse | null> | undefined;

  const store: NftsStoreType = createQueryStore<NftResponse, NftParams, NftsState>(
    {
      enabled,
      keepPreviousData: true,
      params: FIRST_PAGE,
      staleTime: NFTS_STALE_TIME,
      fetcher: ({ request }, abortController) =>
        request.type === 'page' ? fetchSummaries(request.pageKey, abortController) : fetchMembers(address, request.id, abortController),
      setData: setNftData,
      onFetched: ({ data }) => {
        if (data.type === 'page') void store.getState().fetchOpenCollections();
      },
    },

    (set, get) => {
      function updateExpansion(key: string, action: 'open' | 'toggle'): void {
        const state = get();
        const id = key.toLowerCase();
        const wasOpen = state.openCollections.has(id);
        if (wasOpen && action === 'open') return;

        const openCollections = new Set(state.openCollections);
        if (wasOpen) {
          openCollections.delete(id);
        } else {
          openCollections.add(id);
          limitOpenCollections(openCollections);
        }

        set({ openCollections });
        if (!wasOpen && state.enabled && state.collections.has(id)) void state.fetch(collectionRequest(id));
      }

      return {
        address,
        collections: new Map(),
        collectionNfts: new Map(),
        nextPageKey: null,
        openCollections: new Set(['showcase']),

        fetchNextPage: async () => {
          if (get().status === 'loading') await get().fetch(FIRST_PAGE);

          const { nextPageKey, fetch } = get();
          if (!nextPageKey) return;

          appending ??= fetch({ request: { type: 'page', pageKey: nextPageKey } }, { force: true }).finally(() => {
            appending = undefined;
          });
          await appending;
        },

        fetchOpenCollections: async (force = false) => {
          const state = get();
          const requests: Promise<unknown>[] = [];
          for (const id of state.openCollections) {
            if (!state.collections.has(id)) continue;
            requests.push(state.fetch(collectionRequest(id), { force }));
          }
          await Promise.all(requests);
        },

        openCollection: key => updateExpansion(key, 'open'),
        toggleCollection: key => updateExpansion(key, 'toggle'),

        refresh: async () => {
          const state = get();
          await Promise.all([state.fetch(FIRST_PAGE, { staleTime: time.seconds(5) }), state.fetchOpenCollections(true)]);
        },

        invalidateCollection: collectionId => {
          const state = get();
          const id = collectionId.toLowerCase();
          const params = collectionRequest(id);
          const queryCache = { ...state.queryCache };
          delete queryCache[FIRST_PAGE_KEY];
          delete queryCache[getQueryKey(params)];

          const collectionNfts = new Map(state.collectionNfts);
          collectionNfts.delete(id);
          set({ collectionNfts, queryCache });

          if (state.enabled) {
            void state.fetch(FIRST_PAGE);
            void state.fetch(params);
          }
        },
      };
    },

    address
      ? {
          storageKey: `accountNfts_${address}`,
          partialize: ({ collections, collectionNfts, openCollections, nextPageKey }) => ({
            collections,
            collectionNfts,
            openCollections,
            nextPageKey,
          }),
        }
      : undefined
  );

  return store;

  async function fetchSummaries(pageKey: string | null, abortController: AbortController | null): Promise<NftResponse> {
    const refreshing = pageKey === null;
    if (refreshing && appending) await appending;

    const page = await fetchCollectionPage(address, pageKey, abortController);
    const previous = store.getState();
    const loaded = previous.collections;

    if (!page) return { type: 'page', collections: refreshing ? new Map() : loaded, nextPageKey: null };

    const collections = new Map(refreshing ? undefined : loaded);
    let nextPageKey = mergePage(page);

    if (refreshing && loaded.size > 0) {
      const wasFullyLoaded = previous.nextPageKey === null;
      while (nextPageKey && collections.size < loaded.size) await appendPage(nextPageKey);

      if (nextPageKey && hasMissingOpenCollection(previous, collections)) await appendPage(nextPageKey);
      if (nextPageKey && wasFullyLoaded) await appendPage(nextPageKey);
    }

    return { type: 'page', collections, nextPageKey };

    async function appendPage(cursor: string): Promise<void> {
      const page = await fetchCollectionPage(address, cursor, abortController);
      nextPageKey = page ? mergePage(page) : null;
    }

    function mergePage(page: CollectionPage): string | null {
      for (const collection of page.data) {
        if (!collection) continue;

        const id = collection.id.toLowerCase();
        const existing = loaded.get(id);
        collections.set(id, existing && shallowEqual(existing, collection) ? existing : collection);
      }
      return page.nextPageKey || null;
    }
  }
}

// ============ Fetching and Publication ======================================== //

async function fetchCollectionPage(
  address: string,
  pageKey: string | null,
  abortController: AbortController | null
): Promise<CollectionPage | null> {
  let cursor = pageKey;
  do {
    const { nftCollections: page } = await arcClient.getNftCollections(
      { walletAddress: address, limit: NFTS_PAGE_SIZE, pageKey: cursor },
      { abortController }
    );
    if (page.data.some(Boolean)) return page;
    cursor = page.nextPageKey ?? null;
  } while (cursor);

  return null;
}

function hasMissingOpenCollection(previous: NftsState, collections: NftsState['collections']): boolean {
  for (const id of previous.openCollections) {
    if (previous.collections.has(id) && !collections.has(id)) return true;
  }
  return false;
}

async function fetchMembers(walletAddress: string, id: string, abortController: AbortController | null): Promise<NftResponse> {
  const { nftsByCollection } = await arcClient.getNftsByCollection({ walletAddress, collectionId: id }, { abortController });
  const chainIds = useBackendNetworksStore.getState().getChainsIdByName();
  const assets: CollectionNfts = new Map();
  for (const nft of nftsByCollection) {
    const asset = parseUniqueAsset(nft, chainIds);
    assets.set(asset.uniqueId, asset);
  }
  return { type: 'collection', id, assets };
}

function setNftData({ data, set }: SetDataParams<NftResponse, NftParams, NftsState>): void {
  if (data.type === 'collection') {
    set(state => ({ collectionNfts: new Map(state.collectionNfts).set(data.id, data.assets) }));
    return;
  }

  set({ collections: data.collections, nextPageKey: data.nextPageKey });
}

function collectionRequest(id: string): NftParams {
  return { request: { type: 'collection', id } };
}

// ============ Collection Preferences ========================================== //

function limitOpenCollections(open: Set<string>): void {
  const savedGroups = Number(open.has('showcase')) + Number(open.has('hidden'));
  if (open.size - savedGroups <= MAX_OPEN_COLLECTIONS) return;

  for (const id of open) {
    if (id === 'showcase' || id === 'hidden') continue;
    open.delete(id);
    return;
  }
}
