import { address } from '@solana/addresses';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createSolanaRpcWithTimeout } from './solanaRpc';

const ACCOUNT = address('11111111111111111111111111111111');
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function stallUntilAborted() {
  fetchMock.mockImplementation(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      })
  );
}

it('fails a stalled request with a readable error and allows the next request', async () => {
  stallUntilAborted();
  const rpc = createSolanaRpcWithTimeout('https://rpc.example.invalid');
  await Promise.all([
    expect(rpc.getBalance(ACCOUNT).send()).rejects.toThrow('The Solana network took too long to respond'),
    vi.advanceTimersByTimeAsync(15_000),
  ]);

  fetchMock.mockResolvedValue(new Response(JSON.stringify({ jsonrpc: '2.0', id: '1', result: { context: { slot: 1 }, value: 5 } })));
  await expect(rpc.getBalance(ACCOUNT).send()).resolves.toMatchObject({ value: 5n });
  expect(vi.getTimerCount()).toBe(0);
});

it('keeps caller cancellation separate from a timeout', async () => {
  stallUntilAborted();
  const controller = new AbortController();
  const request = createSolanaRpcWithTimeout('https://rpc.example.invalid').getBalance(ACCOUNT).send({ abortSignal: controller.signal });
  await Promise.all([
    expect(request).rejects.toMatchObject({ name: 'AbortError' }),
    vi.advanceTimersByTimeAsync(1).then(() => controller.abort()),
  ]);
  expect(vi.getTimerCount()).toBe(0);
});
