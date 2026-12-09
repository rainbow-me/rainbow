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

  it('treats a rejected market (4xx) as no links', async () => {
    const { RainbowFetchError } = await import('@/framework/data/http/rainbowFetch');
    get.mockRejectedValue(new RainbowFetchError({ message: "invalid market 'BTC'", response: new Response(null, { status: 400 }) }));
    const { usePerpMarketLinksStore } = await import('./perpMarketLinksStore');

    await expect(usePerpMarketLinksStore.getState().fetch({ symbol: 'BTC' }, { throwOnError: true })).resolves.toBeNull();
    expect(usePerpMarketLinksStore.getState().getLinks('BTC')).toBeNull();
  });

  it('makes no request without a symbol', async () => {
    const { usePerpMarketLinksStore } = await import('./perpMarketLinksStore');

    await usePerpMarketLinksStore.getState().fetch({ symbol: '' });

    expect(get).not.toHaveBeenCalled();
  });
});
