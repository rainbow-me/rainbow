import { isAddress } from 'viem';
import { expect, it } from 'vitest';

import { DAI_ADDRESS, USDC_ADDRESS } from '@/references/constants';

import { createMockPositionAsset, type MockPositionAssetSymbol } from './assets';

it.each<MockPositionAssetSymbol>(['USDC', 'DAI', 'CRV', 'veCRV', 'MOCK', 'DUST', 'SMALL', 'LP'])(
  'uses a valid EVM address for the %s position fixture',
  symbol => {
    const asset = createMockPositionAsset(symbol, 1);
    expect(isAddress(asset.address)).toBe(true);
    expect(asset.mainnetAddress).toBe(asset.address);
    expect(asset.uniqueId).toBe(`${asset.address}_1`);
  }
);

it('uses native ETH and canonical token addresses and decimals', () => {
  expect(createMockPositionAsset('ETH', 2000)).toMatchObject({ address: 'eth', uniqueId: 'eth_1', decimals: 18 });
  expect(createMockPositionAsset('USDC', 1)).toMatchObject({ address: USDC_ADDRESS, decimals: 6 });
  expect(createMockPositionAsset('DAI', 1)).toMatchObject({ address: DAI_ADDRESS, decimals: 18 });
});
