import { afterAll, expect, it, vi } from 'vitest';

import { ChainId } from '@/features/network/types/backendNetworks';
import { fetchTokenSearch } from '@/features/token-search/data/tokenSearch';
import { time } from '@/framework/core/utils/time';

import { useSwapTokenSearchStore } from './searchV2';

// Install the clock before the store captures it to delay saving.
vi.hoisted(() => vi.useFakeTimers());
afterAll(() => vi.useRealTimers());

vi.mock('@/features/token-search/data/tokenSearch', async importOriginal => ({
  ...(await importOriginal<typeof import('@/features/token-search/data/tokenSearch')>()),
  fetchTokenSearch: vi.fn(),
}));
vi.mock('@/features/config/stores/remoteConfig', () => import('@/features/config/stores/__mocks__/remoteConfig'));
vi.mock('@/state/swaps/swapsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useSwapsStore: createBaseStore(() => ({ selectedOutputChainId: 8453 })) };
});
vi.mock('@/features/solana/data/solanaBalancesStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useSolanaBalancesAddress: createBaseStore(() => null) };
});
vi.mock('@/handlers/web3', () => ({ getProvider: vi.fn() }));

it('restores the default list after a restart', async () => {
  const address = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
  vi.mocked(fetchTokenSearch).mockResolvedValue({
    sections: [
      {
        type: 'SECTION_TYPE_TOP',
        items: [
          {
            id: 'USDC',
            token: {
              symbol: 'USDC',
              name: 'USDC',
              iconUrl: 'https://example.com/icon.png',
              verification: 'VERIFICATION_STATUS_VERIFIED',
              instances: [{ assetId: `eip155:8453/erc20:${address}`, decimals: 6 }],
            },
          },
        ],
      },
    ],
  });
  const params = { query: '', chainId: ChainId.base, includeSolana: false };
  const results = await useSwapTokenSearchStore.getState().fetch(params, { force: true });
  expect(results?.verified).toMatchObject([{ address, chainId: ChainId.base }]);

  const { name, storage, version } = useSwapTokenSearchStore.persist?.getOptions() ?? {};
  if (!name || !storage) throw new Error('Swap token search is not saved');
  await vi.advanceTimersByTimeAsync(time.seconds(10));
  const saved = await storage.getItem(name);

  // Clear the memory cache and put back only what was saved, as a restart would.
  useSwapTokenSearchStore.setState({ queryCache: {} });
  await storage.setItem(name, { ...useSwapTokenSearchStore.getState(), ...saved?.state }, version);
  await vi.advanceTimersByTimeAsync(time.seconds(10));
  await useSwapTokenSearchStore.persist?.rehydrate();

  expect(useSwapTokenSearchStore.getState().getCacheEntry(params)?.data).toEqual(results);
});
