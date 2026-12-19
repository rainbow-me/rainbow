import { beforeEach, expect, it } from 'vitest';

import { transformPositions } from '.';
import { FIXTURE_PARAMS } from '../../__fixtures__/ListPositions';
import { createMockAsset } from '../../__fixtures__/mocks/assets';
import { createMockPosition, createMockResponse, createMockStats } from '../../__fixtures__/mocks/positions';
import { setPositionValueFilter } from '../../__fixtures__/positionFilters';
import { DetailType, PositionName } from '../../types/generated/positions/positions';

beforeEach(() => setPositionValueFilter(false));

it('normalizes checksummed position IDs without changing position data', () => {
  const address = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
  const decimals = 6;
  const source = createMockAsset('USDC', 1, { address, decimals });
  const response = createMockResponse(
    [
      createMockPosition({
        id: 'aave:1',
        protocolName: 'Aave V3',
        canonicalProtocolName: 'aave',
        protocolVersion: 'v3',
        positionName: PositionName.LENDING,
        detailType: DetailType.LENDING,
        assetValue: '100',
        debtValue: '0',
        netValue: '100',
        tokens: { supplyTokenList: [{ amount: '100', asset: source, assetValue: '100' }] },
      }),
    ],
    createMockStats('aave', { totalDeposits: '100', totalBorrows: '0', totalRewards: '0', totalLocked: '0' })
  );

  const { asset, quantity, value } = transformPositions(response, FIXTURE_PARAMS).positions.aave.deposits[0];
  expect(asset).toMatchObject({ address, decimals, chainId: 1, uniqueId: `${address.toLowerCase()}_1` });
  expect(quantity).toBe('100');
  expect(value.amount).toBe('100');
});
