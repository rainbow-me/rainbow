import { expect, it, vi } from 'vitest';

import { rainbowFetch } from '@/framework/data/http/rainbowFetch';
import {
  TransactionAssetType,
  TransactionErrorType,
  TransactionScanResultType,
  type SimulateMessageQuery,
} from '@/graphql/__generated__/metadataPOST';
import { GraphQLResponseError } from '@/graphql/utils/getFetchRequester';

import { scanMessage, type MessageScan } from '../data/scanMessage';
import { getMessageCardStatus } from './getMessageCardStatus';
import { getMessageRowContent } from './getSimulationRowContent';

vi.mock('@/framework/data/http/rainbowFetch', () => ({ rainbowFetch: vi.fn() }));

function scan(simulateMessage: SimulateMessageQuery['simulateMessage'], errors?: { message: string }[]): Promise<MessageScan> {
  vi.mocked(rainbowFetch).mockResolvedValue({ data: { data: { simulateMessage }, errors }, status: 200, headers: new Headers() });
  return scanMessage({ address: '0xa', chainId: 1, method: 'eth_signTypedData_v4', message: '{}', domain: '' }, 'USD');
}

it('requires measured empty lists, not a verdict alone or unreadable effects, to report no changes', async () => {
  const empty = await scan({ simulation: { in: [], out: [], approvals: [] } });
  const verdictOnly = await scan({ scanning: { result: TransactionScanResultType.Ok } });
  const unreadable = await scan({ simulation: { in: [null], out: [], approvals: [] } }, [{ message: 'could not resolve the asset' }]);

  expect(getMessageCardStatus(empty, false, false)).toBe('empty');
  expect(getMessageCardStatus(verdictOnly, false, false)).toBe('unavailable');
  expect(getMessageCardStatus(unreadable, false, false)).toBe('unavailable');
});

it('keeps verified allowances on unsupported scans without masking explicit warnings or failures', async () => {
  const error = { type: TransactionErrorType.Unsupported };
  const unsupported = await scan({ error });
  const warning = await scan({ error, scanning: { result: TransactionScanResultType.Warning } }, [{ message: 'partial scan' }]);
  const reverted = await scan({ error: { type: TransactionErrorType.Revert } });

  expect(getMessageCardStatus(undefined, true, true)).toBe('approval');
  expect(getMessageCardStatus(unsupported, true, false)).toBe('approval');
  expect(getMessageCardStatus(warning, true, false)).toBe('WARNING');
  expect(getMessageCardStatus(reverted, true, false)).toBe('failed');
});

it('propagates the GraphQL rejection when the scanner returns no data', async () => {
  await expect(scan(null, [{ message: 'upstream service denied the request' }])).rejects.toBeInstanceOf(GraphQLResponseError);
});

it('keeps the reported approval cap exact and treats the transfer price as a total', async () => {
  const asset = {
    assetCode: '0xabc',
    type: TransactionAssetType.Token,
    name: 'Token',
    symbol: 'TOK',
    decimals: 18,
    network: 'mainnet',
    iconURL: '',
  };
  const result = await scan({
    simulation: {
      approvals: [{ asset, quantityAllowed: '12345000000000000001' }],
      out: [{ asset, quantity: '123456789000000000', price: 493.827156 }],
    },
  });

  const rows = 'rows' in result ? result.rows?.map(effect => getMessageRowContent(effect, 'USD')) : undefined;
  expect(rows).toMatchObject([
    { type: 'approve', label: '12.345000000000000001 TOK' },
    { type: 'send', label: '0.123457 TOK', fiatValue: '$493.83' },
  ]);
});
