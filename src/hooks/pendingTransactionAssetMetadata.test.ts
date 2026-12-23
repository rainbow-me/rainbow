import { afterEach, expect, it, vi } from 'vitest';

import { TransactionStatus } from '@/entities/transactions';
import { queryClient } from '@/react-query';
import { consolidatedTransactionsQueryFunction, consolidatedTransactionsQueryKey } from '@/resources/transactions/consolidatedTransactions';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/env', () => ({ IS_TEST: false, IS_DEV: false, IS_PROD: false, IS_STORE_INSTALL: false, RPC_PROXY_API_KEY: undefined }));
vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({ get: mocks.get }) }));

afterEach(() => {
  vi.clearAllMocks();
  queryClient.clear();
});

const ADDRESS = '0x123';
const HASH = `0x${'a'.repeat(64)}`;
const ASSET_CODE = '0x176211869cA2b568f2A7D4EE941E073a821EE1ff';

function response(status: TransactionStatus = TransactionStatus.confirmed) {
  return {
    result: {
      hash: HASH,
      status,
      network: 'linea',
      addressFrom: ADDRESS,
      addressTo: '0x59916DA825D2D2eC1BF878D71c88826F6633ecca',
      minedAt: '2026-12-18T21:34:41Z',
      blockNumber: '32932559',
      nonce: '6',
      meta: { type: 'deposit', action: 'Deposit Erc20' },
      changes: [
        {
          asset: { assetCode: ASSET_CODE, decimals: 6, name: 'USD Coin', symbol: 'USDC', network: 'linea' },
          quantity: '2220000',
          direction: 'out',
        },
      ],
    },
  };
}

it.each([undefined, null, ''])('keeps the history page when assetCode is %s', async assetCode => {
  const unidentified = response().result;
  Object.assign(unidentified.changes[0].asset, { assetCode });
  const valid = { ...response().result, hash: `0x${'b'.repeat(64)}` };
  mocks.get.mockResolvedValue({ data: { result: [unidentified, valid] } });

  const page = await consolidatedTransactionsQueryFunction({
    queryKey: consolidatedTransactionsQueryKey({ address: ADDRESS, currency: 'USD', chainIds: [59144] }),
  } as Parameters<typeof consolidatedTransactionsQueryFunction>[0]);

  expect(page.transactions).toHaveLength(2);
  expect(page.transactions[0].changes).toHaveLength(1);
  expect(page.transactions[0].asset).toMatchObject({ address: '', uniqueId: '_59144', name: 'USD Coin', symbol: 'USDC' });
  expect(page.transactions[0].changes?.[0]?.asset.balance?.amount).toBe('2.22');
  expect(page.transactions[1].asset).toMatchObject({ address: ASSET_CODE, uniqueId: `${ASSET_CODE.toLowerCase()}_59144` });
});
