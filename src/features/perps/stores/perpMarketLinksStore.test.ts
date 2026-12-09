import { beforeEach, describe, expect, it, vi } from 'vitest';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({ get }) }));

describe('usePerpMarketLinksStore', () => {
  beforeEach(() => {
    vi.resetModules();
    get.mockReset();
  });

  it('keeps each market under its own symbol', async () => {
    get.mockImplementation((_, { params }: { params: { markets: string } }) =>
      Promise.resolve({ data: { result: { [params.markets]: { market: params.markets, underlyingAsset: { name: params.markets } } } } })
    );
    const { usePerpMarketLinksStore } = await import('./perpMarketLinksStore');
    const store = usePerpMarketLinksStore.getState();

    await store.fetch({ symbol: 'xyz:NVDA' });
    await store.fetch({ symbol: 'xyz:TSLA' });

    expect(get).toHaveBeenCalledWith('/tokens/GetPerpMarkets', { params: { markets: 'xyz:NVDA' } });
    expect(usePerpMarketLinksStore.getState().getLinks('xyz:NVDA')?.underlyingAsset?.name).toBe('xyz:NVDA');
    expect(usePerpMarketLinksStore.getState().getLinks('xyz:TSLA')?.underlyingAsset?.name).toBe('xyz:TSLA');
    expect(usePerpMarketLinksStore.getState().getLinks('xyz:GOLD')).toBeNull();
  });

  it('fails on a gateway error instead of caching no links', async () => {
    const { RainbowFetchError } = await import('@/framework/data/http/rainbowFetch');
    // The gateway reports an upstream outage as a 400
    get.mockRejectedValueOnce(new RainbowFetchError({ message: 'unexpected error', response: new Response(null, { status: 400 }) }));
    get.mockResolvedValueOnce({
      data: { result: { 'xyz:NVDA': { market: 'xyz:NVDA', underlyingAsset: { name: 'NVIDIA Corporation' } } } },
    });
    const { usePerpMarketLinksStore } = await import('./perpMarketLinksStore');

    await expect(usePerpMarketLinksStore.getState().fetch({ symbol: 'xyz:NVDA' }, { throwOnError: true })).rejects.toThrow();
    await usePerpMarketLinksStore.getState().fetch({ symbol: 'xyz:NVDA' });

    expect(get).toHaveBeenCalledTimes(2);
    expect(usePerpMarketLinksStore.getState().getLinks('xyz:NVDA')?.underlyingAsset?.name).toBe('NVIDIA Corporation');
  });

  it('makes no request without a symbol', async () => {
    const { usePerpMarketLinksStore } = await import('./perpMarketLinksStore');

    await usePerpMarketLinksStore.getState().fetch({ symbol: '' });

    expect(get).not.toHaveBeenCalled();
  });
});
