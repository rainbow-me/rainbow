import { describe, expect, it } from 'vitest';

import { getUniqueId } from '@/entities/assetId';
import { type UnderlyingStock } from '@/entities/tokens';
import { ChainId } from '@/features/network/types/backendNetworks';

import { type Asset, type UserAsset, type UserAssetsState } from './types';
import { setUserAssets } from './utils';

const ADDRESS = '0x0000000000000000000000000000000000000001';

function userAsset(asset: Partial<Asset> = {}): UserAsset {
  return {
    asset: {
      address: '0x00000000000000000000000000000000000000aa',
      chainId: ChainId.base,
      name: 'Token',
      symbol: 'TKN',
      decimals: 18,
      type: 'erc20',
      network: 'base',
      verified: false,
      transferable: true,
      colors: { primary: '#000000' },
      price: { value: 1, changedAt: 0, relativeChange24h: 0 },
      bridging: { bridgeable: false, networks: {} },
      ...asset,
    } as Asset,
    quantity: '1000000000000000000',
    value: '1',
    smallBalance: false,
    updatedAt: '0',
  };
}

function emptyState() {
  return { address: ADDRESS, userAssets: new Map(), hiddenAssets: new Set() } as unknown as UserAssetsState;
}

describe('setUserAssets', () => {
  it('accepts an asset whose networks map the API omitted', () => {
    const next = setUserAssets({ address: ADDRESS, state: emptyState(), userAssets: [userAsset()], positionTokenAddresses: new Set() });

    const parsed = [...next.userAssets.values()][0];
    expect(parsed.networks).toEqual({});
    expect(parsed.mainnetAddress).toBeUndefined();
  });

  const NVIDIA = { name: 'NVIDIA Corporation', ticker: 'NVDA' };
  const ICON = 'https://rainbowme-res.cloudinary.com/image/upload/underlying-assets/us67066g1040.png';

  it.each<[string, Pick<Asset, 'assetClass' | 'underlyingAsset'>, UnderlyingStock | undefined]>([
    [
      'tokenized stock with an icon',
      { assetClass: 'ASSET_CLASS_TOKENIZED_EQUITY', underlyingAsset: { ...NVIDIA, iconUrl: ICON } },
      { name: NVIDIA.name, iconUrl: ICON },
    ],
    [
      'tokenized stock without an icon',
      { assetClass: 'ASSET_CLASS_TOKENIZED_EQUITY', underlyingAsset: NVIDIA },
      { name: NVIDIA.name, iconUrl: undefined },
    ],
    [
      'tokenized stock with an empty icon',
      { assetClass: 'ASSET_CLASS_TOKENIZED_EQUITY', underlyingAsset: { ...NVIDIA, iconUrl: '' } },
      { name: NVIDIA.name, iconUrl: undefined },
    ],
    ['tokenized stock without an underlying asset', { assetClass: 'ASSET_CLASS_TOKENIZED_EQUITY' }, undefined],
    [
      'tokenized stock with an empty underlying name',
      { assetClass: 'ASSET_CLASS_TOKENIZED_EQUITY', underlyingAsset: { ...NVIDIA, name: '' } },
      undefined,
    ],
    ['stablecoin', { assetClass: 'ASSET_CLASS_STABLECOIN', underlyingAsset: { name: 'US Dollar', ticker: 'USD' } }, undefined],
    ['crypto with an underlying asset', { assetClass: 'ASSET_CLASS_CRYPTO', underlyingAsset: NVIDIA }, undefined],
    ['no asset class', { underlyingAsset: NVIDIA }, undefined],
  ])('%s', (_, fields, underlyingStock) => {
    const address = '0x00000000000000000000000000000000000000bb';
    const next = setUserAssets({
      address: ADDRESS,
      state: emptyState(),
      userAssets: [userAsset({ address, name: 'NVIDIA • Robinhood Token', ...fields })],
      positionTokenAddresses: new Set(),
    });

    const uniqueId = getUniqueId(address, ChainId.base);
    for (const parsed of [next.userAssets.get(uniqueId), next.legacyUserAssets.find(asset => asset.uniqueId === uniqueId)]) {
      expect(parsed?.name).toBe('NVIDIA • Robinhood Token');
      expect(parsed?.underlyingStock).toEqual(underlyingStock);
    }
  });
});
