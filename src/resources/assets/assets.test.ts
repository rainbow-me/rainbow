import { expect, expectTypeOf, it, vi } from 'vitest';

import { type AssetNetworks } from '@/entities/assetNetworks';
import { ChainId, Network } from '@/features/network/types/backendNetworks';
import { type Asset } from '@/features/positions/types/generated/transaction/transaction';
import { type AddysClaimable, type BaseClaimable } from '@/resources/addys/claimables/types';

import { parseAsset, parseGoldskyAddressAsset } from './assets';

vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({ getChainsIdByName: () => ({ base: ChainId.base }), getChainsNativeAsset: () => ({}) }),
  },
}));

it('preserves transaction token identity, metadata and transferred quantity without deployment metadata', () => {
  const asset: Asset = {
    assetCode: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    decimals: 6,
    iconUrl: 'https://example.com/usdc.png',
    name: 'USD Coin',
    network: 'base',
    chainId: String(ChainId.base),
    price: { value: '1', changedAt: undefined, relativeChange24h: '0' },
    symbol: 'USDC',
    type: 'stablecoin',
    interface: 'erc20',
    colors: { primary: '#2775CA', fallback: '', shadow: '' },
    networks: [],
    bridging: undefined,
    trash: false,
    probableSpam: false,
    tokenId: '',
    verified: true,
    defiPosition: false,
    transferable: true,
    hasTransferable: true,
    creationDate: undefined,
  };
  expect(parseGoldskyAddressAsset({ assetData: { asset, quantity: '2500000' } })).toMatchObject({
    address: asset.assetCode,
    chainId: ChainId.base,
    uniqueId: `${asset.assetCode.toLowerCase()}_${ChainId.base}`,
    name: 'USD Coin',
    symbol: 'USDC',
    decimals: 6,
    icon_url: asset.iconUrl,
    colors: asset.colors,
    price: { value: 1 },
    balance: { amount: '2.5' },
  });
});

it('preserves the claimable deployment map required by token and network selection', () => {
  const address = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
  const networks: AssetNetworks = { [ChainId.base]: { address, decimals: 6 } };
  const parsed = parseAsset({
    address,
    asset: {
      asset_code: address,
      decimals: 6,
      name: 'USD Coin',
      symbol: 'USDC',
      network: Network.base,
      networks,
    },
  });

  expect(parsed.networks).toBe(networks);
  expect(ChainId.base in parsed.networks).toBe(true);
  expect(parsed.networks[ChainId.base]?.address).toBe(address);
  expect(parsed.networks[ChainId.mainnet]).toBeUndefined();
  expectTypeOf(parsed.networks).toEqualTypeOf<AssetNetworks>();
  expectTypeOf<AddysClaimable['asset']['networks']>().toEqualTypeOf<AssetNetworks>();
  expectTypeOf<AddysClaimable['assets'][number]['asset']['networks']>().toEqualTypeOf<AssetNetworks>();
  expectTypeOf<BaseClaimable['asset']['networks']>().toEqualTypeOf<AssetNetworks>();
  expectTypeOf<BaseClaimable['assets'][number]['asset']['networks']>().toEqualTypeOf<AssetNetworks>();
});
