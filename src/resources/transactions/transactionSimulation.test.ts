import { expect, it, vi } from 'vitest';

import { rainbowFetch } from '@/framework/data/http/rainbowFetch';
import { GraphQLResponseError } from '@/graphql/utils/getFetchRequester';

import { simulateTransactions } from './transactionSimulation';

vi.mock('@/framework/data/http/rainbowFetch', () => ({ rainbowFetch: vi.fn() }));

const blockaidError = 'failed to scan transactions: blockaid returned status code 403';
const result = { simulation: { in: [], out: [], approvals: [] } };

function respondWith(body: { data: unknown; errors?: { message: string }[] }) {
  vi.mocked(rainbowFetch).mockResolvedValue({ data: body, headers: new Headers(), status: 200 });
}

const request = { chainId: 1, transactions: [{ from: '0xa', to: '0xb', data: '0x', value: '0x0' }] };

it('propagates the error when a batch simulation fails', async () => {
  respondWith({ data: { simulateTransactions: null }, errors: [{ message: blockaidError }] });
  const estimate = simulateTransactions(request);

  await expect(estimate).rejects.toThrow(blockaidError);
  await expect(estimate).rejects.toBeInstanceOf(GraphQLResponseError);
});

it('returns the batch result when the response also carries errors', async () => {
  respondWith({ data: { simulateTransactions: [result] }, errors: [{ message: 'a nested field failed' }] });
  await expect(simulateTransactions(request)).resolves.toEqual([result]);
});
