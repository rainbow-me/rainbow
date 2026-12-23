import { afterEach, expect, it, vi } from 'vitest';

import networkFixture from '../__fixtures__/networks.json';
import { BACKEND_NETWORKS_QUERY } from './backendNetworksQuery';
import { fetchBackendNetworks } from './fetchBackendNetworks';

vi.mock('react-native-dotenv', () => ({ METADATA_BASE_URL: 'https://metadata.test' }));

afterEach(() => vi.unstubAllGlobals());

it('opts the shared network request into Solana and retains the backend response', async () => {
  const fetch = vi.fn().mockResolvedValue({ json: async () => ({ data: networkFixture }) });
  vi.stubGlobal('fetch', fetch);

  expect(await fetchBackendNetworks()).toBe(networkFixture);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe('https://metadata.test/v1/graph');
  expect(options.method).toBe('POST');
  expect(JSON.parse(options.body)).toEqual({
    query: BACKEND_NETWORKS_QUERY,
    variables: { device: 'APP', includeTestnets: true, includeSolana: true },
  });
});
