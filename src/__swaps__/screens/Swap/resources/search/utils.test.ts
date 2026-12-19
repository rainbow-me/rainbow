import { expect, it, vi } from 'vitest';

import { type SearchAsset } from '@/__swaps__/types/search';
import { ChainId } from '@/features/network/types/backendNetworks';

import { parseTokenSearchAcrossNetworks, parseTokenSearchResults } from './utils';

vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: { getState: () => ({ getChainsNativeAsset: () => ({ 1: { address: 'eth' }, 8453: { address: 'eth' } }) }) },
}));

const asset: SearchAsset = {
  address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  chainId: ChainId.base,
  decimals: 6,
  name: 'USD Coin',
  symbol: 'USDC',
  uniqueId: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913_8453',
  highLiquidity: true,
  isRainbowCurated: true,
  isVerified: true,
  networks: {
    [ChainId.mainnet]: { address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
    [ChainId.base]: { address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
  },
};

it('normalizes IDs in every legacy search projection without rewriting source metadata', () => {
  expect(parseTokenSearchResults([asset], ChainId.base)[0].uniqueId).toBe(`${asset.address.toLowerCase()}_8453`);
  expect(parseTokenSearchResults([asset])[0].uniqueId).toBe(`${asset.address.toLowerCase()}_8453`);
  expect(parseTokenSearchAcrossNetworks([asset])[0].uniqueId).toBe(`${asset.networks[ChainId.mainnet]?.address.toLowerCase()}_1`);
  expect(asset.address).toBe('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913');
});
