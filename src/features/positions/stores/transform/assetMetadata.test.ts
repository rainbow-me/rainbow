import { beforeEach, expect, expectTypeOf, it } from 'vitest';

import { type AddressOrEth } from '@/__swaps__/types/assets';
import { type AssetNetworks } from '@/entities/assetNetworks';
import { ETH_ADDRESS, USDC_ADDRESS } from '@/references/constants';

import { transformPositions } from '.';
import { FIXTURE_PARAMS } from '../../__fixtures__/ListPositions';
import { createMockAsset } from '../../__fixtures__/mocks/assets';
import { createMockPosition, createMockResponse, createMockStats } from '../../__fixtures__/mocks/positions';
import { setPositionValueFilter } from '../../__fixtures__/positionFilters';
import { type PositionAsset } from '../../types';
import { DetailType, PositionName } from '../../types/generated/positions/positions';

beforeEach(() => setPositionValueFilter(false));

it.each([
  { address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', symbol: 'USDC', decimals: 6, mainnetAddress: undefined, expected: undefined },
  { address: USDC_ADDRESS, symbol: 'USDC', decimals: 6, mainnetAddress: undefined, expected: undefined },
  { address: USDC_ADDRESS, symbol: 'USDC', decimals: 6, mainnetAddress: '', expected: undefined },
  { address: USDC_ADDRESS, symbol: 'USDC', decimals: 6, mainnetAddress: USDC_ADDRESS, expected: USDC_ADDRESS },
  { address: ETH_ADDRESS, symbol: 'ETH', decimals: 18, mainnetAddress: ETH_ADDRESS, expected: ETH_ADDRESS },
])('preserves $symbol position data with mainnetAddress=$mainnetAddress', ({ address, symbol, decimals, mainnetAddress, expected }) => {
  const networks = { 1: { address, decimals } };
  const source = createMockAsset(symbol, 1, { address, decimals, mainnetAddress, networks });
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
  expect(asset.mainnetAddress).toBe(expected);
  expect(asset).toMatchObject({ address, decimals, chainId: 1, uniqueId: `${address.toLowerCase()}_1` });
  expect(asset.networks).toBe(networks);
  expect(quantity).toBe('100');
  expect(value.amount).toBe('100');
  expect(source.mainnetAddress).toBe(mainnetAddress);
});

it('models optional mainnet identities and the shared deployment map', () => {
  expectTypeOf<PositionAsset['mainnetAddress']>().toEqualTypeOf<AddressOrEth | undefined>();
  expectTypeOf<PositionAsset['networks']>().toEqualTypeOf<AssetNetworks>();
});
