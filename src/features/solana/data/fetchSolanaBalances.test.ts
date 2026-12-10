import { address as solanaAddress } from '@solana/addresses';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { logger } from '@/logger';

import { fetchSolanaBalances } from './fetchSolanaBalances';

const address = solanaAddress('EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS');

vi.mock('react-native-dotenv', () => ({
  LOG_LEVEL: 'error',
  LOG_DEBUG: '',
  PLATFORM_API_KEY: 'test-only',
  PLATFORM_BASE_URL: 'https://platform.example.invalid',
}));
beforeEach(() => vi.spyOn(logger, 'error').mockImplementation(() => undefined));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('uses the configured platform v2 endpoint and raw-address-to-CAIP boundary', async () => {
  const fetch = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        metadata: { success: true, currency: 'EUR' },
        result: {},
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  );
  vi.stubGlobal('fetch', fetch);
  const controller = new AbortController();
  expect(await fetchSolanaBalances(address, 'EUR', controller)).toMatchObject({ address, currency: 'EUR', balances: [] });
  expect(fetch).toHaveBeenCalledWith(
    'https://platform.example.invalid/v2/balances/GetBalances',
    expect.objectContaining({
      method: 'post',
      signal: expect.any(AbortSignal),
      headers: expect.objectContaining({ Authorization: 'Bearer test-only' }),
      body: JSON.stringify({ accounts: [`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp:${address}`], currency: 'EUR' }),
    })
  );
});

it('forwards caller cancellation through the request-scoped signal', async () => {
  const fetch = vi.fn(
    (_url: unknown, options: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        options.signal?.addEventListener('abort', () => reject(new DOMException('Cancelled', 'AbortError')), { once: true });
      })
  );
  vi.stubGlobal('fetch', fetch);
  const controller = new AbortController();
  const result = fetchSolanaBalances(address, 'USD', controller);
  expect(fetch).toHaveBeenCalled();
  controller.abort();
  await expect(result).resolves.toBeNull();
  expect(logger.error).not.toHaveBeenCalled();
});

it('logs a request timeout without aborting the caller controller', async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_url: unknown, options: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(new DOMException('Timed out', 'AbortError')), { once: true });
        })
    )
  );
  const controller = new AbortController();
  const result = fetchSolanaBalances(address, 'USD', controller);
  await vi.advanceTimersByTimeAsync(30_000);
  await expect(result).resolves.toBeNull();
  expect(controller.signal.aborted).toBe(false);
  expect(logger.error).toHaveBeenCalledTimes(1);
});

it.each(['request', 'parsing'])('logs %s failures and returns null', async failure => {
  const fetch =
    failure === 'request'
      ? vi.fn().mockRejectedValue(new Error('offline'))
      : vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fetch);
  await expect(fetchSolanaBalances(address, 'USD', null)).resolves.toBeNull();
  expect(logger.error).toHaveBeenCalled();
});

it('returns null and logs once when a successful response reports a failed account query', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          metadata: { success: true, currency: 'USD' },
          result: {
            balances: [],
            failedQueries: [{ accountId: `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp:${address}`, code: 'UPSTREAM_UNAVAILABLE' }],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
  );
  await expect(fetchSolanaBalances(address, 'USD', null)).resolves.toBeNull();
  expect(logger.error).toHaveBeenCalledTimes(1);
});
