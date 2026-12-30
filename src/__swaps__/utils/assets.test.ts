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

const token: RainbowToken = {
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

it('finds an owned EVM balance when source metadata has a checksummed address', () => {
  const address = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
  const uniqueId = `${address.toLowerCase()}_8453`;
  const balance = { amount: '2', display: '2 USDC' };
  state.assets.set(uniqueId, { balance, native: { balance: { amount: '2', display: '$2.00' } } });
  expect(transformRainbowTokenToParsedSearchAsset({ ...token, address })).toMatchObject({ uniqueId, balance, address });
});
