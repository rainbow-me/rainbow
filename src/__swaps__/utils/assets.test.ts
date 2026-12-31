import { beforeEach, expect, it, vi } from 'vitest';

import { type RainbowToken } from '@/entities/tokens';
import { ChainId } from '@/features/network/types/backendNetworks';
import { WRAPPED_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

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
    mainnetAddress: undefined,
    balance: { amount: '0', display: '0.00' },
    native: { balance: { amount: '0', display: '0.00' } },
  });
});

it('preserves backend token classifications outside the old swap protocol union', () => {
  expect(transformRainbowTokenToParsedSearchAsset({ ...token, type: 'rainbow-v2' }).type).toBe('rainbow-v2');
});

it('retains Solana deployments when an EVM asset is converted for search', () => {
  const networks = {
    ...token.networks,
    [SOLANA_CHAIN_ID]: { address: WRAPPED_SOL_ADDRESS, decimals: 9 },
  };
  const parsed = transformRainbowTokenToParsedSearchAsset({ ...token, networks });
  expect(parsed.networks).toBe(networks);
  expect(parsed.address).toBe(token.address);
  expect(parsed.chainId).toBe(ChainId.base);
});

it('finds an owned EVM balance when source metadata has a checksummed address', () => {
  const address = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
  const uniqueId = `${address.toLowerCase()}_8453`;
  const balance = { amount: '2', display: '2 USDC' };
  state.assets.set(uniqueId, { balance, native: { balance: { amount: '2', display: '$2.00' } } });
  expect(transformRainbowTokenToParsedSearchAsset({ ...token, address })).toMatchObject({ uniqueId, balance, address });
});
