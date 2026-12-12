import { beforeEach, expect, it, vi } from 'vitest';

import { arcClient } from '@/graphql';
import { type GetNftCollectionsQuery } from '@/graphql/__generated__/arc';

import { createNftsStore } from './createNftsStore';

vi.mock('@/graphql', () => ({ arcClient: { getNftCollections: vi.fn(), getNftsByCollection: async () => ({ nftsByCollection: [] }) } }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: { getState: () => ({ getChainsIdByName: () => ({}) }) },
}));
vi.mock('@/resources/nfts/utils', () => ({}));

const fetchPage = vi.mocked(arcClient.getNftCollections);

function page(ids: readonly string[], nextPageKey: string | null, memberCount = '1'): GetNftCollectionsQuery {
  const data = ids.map(id => ({ id, name: id, imageUrl: '', totalCount: memberCount }));
  return { nftCollections: { data, nextPageKey, totalCollections: data.length } };
}

beforeEach(() => {
  fetchPage.mockReset();
});

it('refreshes the loaded pages and reuses unchanged collections', async () => {
  const store = createNftsStore('0x000000000000000000000000000000000000000a');
  const { fetch, fetchNextPage } = store.getState();

  fetchPage.mockResolvedValueOnce(page(['album', 'sold'], 'second')).mockResolvedValueOnce(page(['kept'], 'third'));
  await fetch();
  await fetchNextPage();
  const kept = store.getState().collections.get('kept');

  fetchPage.mockClear();
  fetchPage.mockResolvedValueOnce(page(['album'], 'new-second', '2')).mockResolvedValueOnce(page(['new', 'kept'], 'new-third'));
  await fetch(undefined, { force: true });

  const { collections, nextPageKey } = store.getState();
  expect(fetchPage.mock.calls.map(([params]) => params.pageKey)).toEqual([null, 'new-second']);
  expect([...collections.keys()]).toEqual(['album', 'new', 'kept']);
  expect(collections.get('album')?.totalCount).toBe('2');
  expect(collections.get('kept')).toBe(kept);
  expect(nextPageKey).toBe('new-third');
});

it('keeps the published pages and cursor if a refresh fails partway through', async () => {
  const store = createNftsStore('0x000000000000000000000000000000000000000b');
  const { fetch, fetchNextPage } = store.getState();

  fetchPage.mockResolvedValueOnce(page(['first'], 'second')).mockResolvedValueOnce(page(['second'], 'third'));
  await fetch();
  await fetchNextPage();
  const loaded = store.getState().collections;

  const pending = Promise.withResolvers<GetNftCollectionsQuery>();
  fetchPage.mockResolvedValueOnce(page(['new'], 'new-second')).mockReturnValueOnce(pending.promise);
  const refresh = fetch(undefined, { force: true });
  await vi.waitFor(() => expect(fetchPage.mock.lastCall?.[0].pageKey).toBe('new-second'));
  expect(store.getState().collections).toBe(loaded);

  pending.reject(new Error('Unavailable'));
  await refresh;
  expect(store.getState().collections).toBe(loaded);
  expect(store.getState().nextPageKey).toBe('third');
});

it('shares an in-flight append and resumes from the refreshed cursor', async () => {
  const store = createNftsStore('0x000000000000000000000000000000000000000c');
  const { fetch, fetchNextPage } = store.getState();

  fetchPage.mockResolvedValueOnce(page(['first'], 'second'));
  await fetch();

  const nextPage = Promise.withResolvers<GetNftCollectionsQuery>();
  fetchPage.mockReturnValueOnce(nextPage.promise);
  const appends = Promise.all([fetchNextPage(), fetchNextPage()]);

  const refreshedPage = Promise.withResolvers<GetNftCollectionsQuery>();
  fetchPage.mockResolvedValueOnce(page(['first'], 'middle')).mockReturnValueOnce(refreshedPage.promise);
  const refresh = fetch(undefined, { force: true });
  nextPage.resolve(page(['second'], 'old-tail'));
  await appends;
  await vi.waitFor(() => expect(fetchPage.mock.lastCall?.[0].pageKey).toBe('middle'));

  fetchPage.mockResolvedValueOnce(page(['tail'], null));
  const append = fetchNextPage();
  refreshedPage.resolve(page(['second'], 'new-tail'));
  await Promise.all([refresh, append]);

  expect(fetchPage.mock.calls.map(([params]) => params.pageKey)).toEqual([null, 'second', null, 'middle', 'new-tail']);
  expect([...store.getState().collections.keys()]).toEqual(['first', 'second', 'tail']);
});

it('continues past an empty page with a cursor and stops at an empty tail', async () => {
  const store = createNftsStore('0x000000000000000000000000000000000000000d');
  const { fetch, fetchNextPage } = store.getState();

  fetchPage
    .mockResolvedValueOnce(page([], 'second'))
    .mockResolvedValueOnce(page(['visible'], 'third'))
    .mockResolvedValueOnce(page([], null));

  await fetch();
  const loaded = store.getState().collections;
  expect([...loaded.keys()]).toEqual(['visible']);

  await fetchNextPage();
  expect(fetchPage.mock.calls.map(([params]) => params.pageKey)).toEqual([null, 'second', 'third']);
  expect(store.getState().collections).toBe(loaded);
  expect(store.getState().nextPageKey).toBeNull();
});

it('keeps an open collection visible when a new holding pushes it onto the next page', async () => {
  const store = createNftsStore('0x000000000000000000000000000000000000000e');
  const { fetch, openCollection } = store.getState();

  fetchPage.mockResolvedValueOnce(page(['a', 'open'], 'second'));
  await fetch();
  openCollection('open');

  fetchPage.mockResolvedValueOnce(page(['new', 'a'], 'second')).mockResolvedValueOnce(page(['open', 'tail'], 'third'));
  await fetch(undefined, { force: true });
  expect([...store.getState().collections.keys()]).toEqual(['new', 'a', 'open', 'tail']);
  expect(store.getState().nextPageKey).toBe('third');
});

it('publishes the new tail when refreshing a previously complete inventory', async () => {
  const store = createNftsStore('0x000000000000000000000000000000000000000f');
  const { fetch } = store.getState();

  fetchPage.mockResolvedValueOnce(page(['a', 'b'], null));
  await fetch();

  fetchPage.mockResolvedValueOnce(page(['a', 'b'], 'edge')).mockResolvedValueOnce(page([], null));
  await fetch(undefined, { force: true });
  expect(store.getState().nextPageKey).toBeNull();

  fetchPage.mockResolvedValueOnce(page(['a', 'b'], 'edge')).mockResolvedValueOnce(page(['c'], 'more'));
  await fetch(undefined, { force: true });
  expect([...store.getState().collections.keys()]).toEqual(['a', 'b', 'c']);
  expect(store.getState().nextPageKey).toBe('more');
});
