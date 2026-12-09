import { expect, it, vi } from 'vitest';

import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { getAddressAndChainIdFromUniqueId } from './ethereumUtils';

vi.mock('@/state/assets/userAssets', () => ({}));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({}));
vi.mock('@/state/wallets/walletsStore', () => ({}));
vi.mock('@/handlers/assets', () => ({}));
vi.mock('@/handlers/web3', () => ({}));
vi.mock('@/utils/openInBrowser', () => ({}));
vi.mock('@/features/network/utils/blockExplorer', () => ({
  getBlockExplorer: vi.fn(),
  openAddressInBlockExplorer: vi.fn(),
  openTokenInBlockExplorer: vi.fn(),
}));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: { getState: () => ({ getChainsIdByName: () => ({ mainnet: 1, solana: SOLANA_CHAIN_ID }) }) },
}));
vi.mock('@/graphql', () => ({ metadataClient: {} }));

const SOLANA_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const EVM_ADDRESS = '0xAbCd000000000000000000000000000000000000';

it.each([
  { id: `${SOLANA_MINT}_solana`, address: SOLANA_MINT, chainId: SOLANA_CHAIN_ID },
  { id: `${SOLANA_MINT}_${SOLANA_CHAIN_ID}`, address: SOLANA_MINT, chainId: SOLANA_CHAIN_ID },
  { id: `${EVM_ADDRESS}_mainnet`, address: EVM_ADDRESS, chainId: 1 },
  { id: `${EVM_ADDRESS}_8453`, address: EVM_ADDRESS, chainId: 8453 },
  { id: 'eth', address: 'eth', chainId: 1 },
])('parses $id without changing address casing', ({ id, address, chainId }) => {
  expect(getAddressAndChainIdFromUniqueId(id)).toEqual({ address, chainId });
});
