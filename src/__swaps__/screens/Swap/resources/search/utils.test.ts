import { address } from '@solana/addresses';
import { zeroAddress } from 'viem';
import { expect, it, vi } from 'vitest';

import { type SearchAsset } from '@/__swaps__/types/search';
import { ChainId } from '@/features/network/types/backendNetworks';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { parseTokenSearchAcrossNetworks, parseTokenSearchResults } from './utils';

vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      getChainsNativeAsset: () => ({ 1: { address: 'eth' }, 8453: { address: '0x0000000000000000000000000000000000000000' } }),
    }),
  },
}));

const mint = address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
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
    [SOLANA_CHAIN_ID]: { address: mint, decimals: 6 },
  },
};

it('selects the requested EVM deployment while retaining the complete deployment map', () => {
  const [selected] = parseTokenSearchResults([asset], ChainId.base);
  expect(selected).toMatchObject({ address: asset.address, chainId: ChainId.base, decimals: 6 });
  expect(selected.mainnetAddress).toBe(asset.networks[ChainId.mainnet]?.address);
  expect(selected.networks).toBe(asset.networks);
});

it('keeps mainnet preference for cross-chain EVM results and does not change the stored map', () => {
  const [selected] = parseTokenSearchAcrossNetworks([asset]);
  expect(selected).toMatchObject({ address: asset.networks[ChainId.mainnet]?.address, chainId: ChainId.mainnet });
  expect(selected.networks).toBe(asset.networks);
});

it('does not turn a Solana deployment into an EVM selection when no EVM deployment is listed', () => {
  const networks = { [SOLANA_CHAIN_ID]: { address: mint, decimals: 9 } };
  const [selected] = parseTokenSearchAcrossNetworks([{ ...asset, networks }]);
  expect(selected).toMatchObject({ address: asset.address, chainId: asset.chainId, decimals: 6 });
  expect(selected.networks).toBe(networks);
});

it('preserves native ETH deployments on Base and the empty-map fallback', () => {
  const native: SearchAsset = {
    ...asset,
    address: zeroAddress,
    decimals: 18,
    networks: { [ChainId.mainnet]: { address: 'eth', decimals: 18 }, [ChainId.base]: { address: zeroAddress, decimals: 18 } },
  };
  expect(parseTokenSearchResults([native], ChainId.base)[0]).toMatchObject({
    address: zeroAddress,
    chainId: ChainId.base,
    isNativeAsset: true,
  });
  expect(parseTokenSearchAcrossNetworks([{ ...asset, networks: {} }])[0]).toMatchObject({ address: asset.address, chainId: asset.chainId });
});

it('normalizes IDs in every legacy search projection without rewriting source metadata', () => {
  expect(parseTokenSearchResults([asset], ChainId.base)[0].uniqueId).toBe(`${asset.address.toLowerCase()}_8453`);
  expect(parseTokenSearchResults([asset])[0].uniqueId).toBe(`${asset.address.toLowerCase()}_8453`);
  expect(parseTokenSearchAcrossNetworks([asset])[0].uniqueId).toBe(`${asset.networks[ChainId.mainnet]?.address.toLowerCase()}_1`);
  expect(asset.address).toBe('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913');
});
