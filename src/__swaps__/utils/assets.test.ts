import { beforeEach, expect, it, vi } from 'vitest';

import { type RainbowToken } from '@/entities/tokens';
import { ChainId } from '@/features/network/types/backendNetworks';

import { transformRainbowTokenToParsedSearchAsset } from './assets';

const state = vi.hoisted(() => ({ assets: new Map() }));
vi.mock('@/state/assets/userAssets', () => ({ useUserAssetsStore: { getState: () => ({ userAssets: state.assets }) } }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({ getChainsName: () => ({ 8453: 'base' }), getChainsIdByName: () => ({ base: 8453 }) }),
  },
}));
vi.mock('@/handlers/assets', () => ({ isNativeAsset: (address: string) => address === 'eth' }));

const token: RainbowToken<ChainId> = {
  address: 'eth',
  chainId: ChainId.base,
  network: 'base',
  uniqueId: 'eth_8453',
  name: 'Ethereum',
  symbol: 'ETH',
  decimals: 18,
  networks: { [ChainId.base]: { address: 'eth', decimals: 18 } },
};

beforeEach(() => state.assets.clear());

it('retains the selected deployment, metadata and owned balance in the EVM conversion', () => {
  const balance = { amount: '2', display: '2 ETH' };
  const nativeBalance = { amount: '4000', display: '$4,000.00' };
  state.assets.set(token.uniqueId, { balance, native: { balance: nativeBalance } });
  expect(transformRainbowTokenToParsedSearchAsset(token)).toMatchObject({
    address: 'eth',
    chainId: ChainId.base,
    chainName: 'base',
    uniqueId: token.uniqueId,
    networks: token.networks,
    isNativeAsset: true,
    balance,
    native: { balance: nativeBalance },
  });
});

it('converts a token without cross-network metadata or owned holdings', () => {
  expect(transformRainbowTokenToParsedSearchAsset({ ...token, networks: undefined })).toMatchObject({
    networks: {},
    balance: { amount: '0', display: '0.00' },
    native: { balance: { amount: '0', display: '0.00' } },
  });
});
