import { beforeEach, describe, expect, it, vi } from 'vitest';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({ get }) }));

const NVDA_ADDRESS = '0xd0601ce157db5bdc3162bbac2a2c8af5320d9eec';

describe('fetchPerpMarketLinks', () => {
  beforeEach(() => {
    vi.resetModules();
    get.mockReset();
  });

  it('requests the markets as one comma-separated batch', async () => {
    get.mockResolvedValue({
      data: { result: { 'xyz:NVDA': { market: 'xyz:NVDA', spotToken: { address: NVDA_ADDRESS, chainId: 4663 } } } },
    });
    const { fetchPerpMarketLinks } = await import('./perpMarketLinksStore');

    await expect(fetchPerpMarketLinks(['xyz:NVDA', 'io:NVDA'])).resolves.toEqual({
      'xyz:NVDA': { market: 'xyz:NVDA', spotToken: { address: NVDA_ADDRESS, chainId: 4663 } },
    });
    expect(get).toHaveBeenCalledWith('/tokens/GetPerpMarkets', { params: { markets: 'xyz:NVDA,io:NVDA' } });
  });
});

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

    expect(usePerpMarketLinksStore.getState().getLinks('xyz:NVDA')?.underlyingAsset?.name).toBe('xyz:NVDA');
    expect(usePerpMarketLinksStore.getState().getLinks('xyz:TSLA')?.underlyingAsset?.name).toBe('xyz:TSLA');
    expect(usePerpMarketLinksStore.getState().getLinks('xyz:GOLD')).toBeNull();
  });

  it('makes no request without a symbol', async () => {
    const { usePerpMarketLinksStore } = await import('./perpMarketLinksStore');

    await usePerpMarketLinksStore.getState().fetch({ symbol: '' });

    expect(get).not.toHaveBeenCalled();
  });
});
