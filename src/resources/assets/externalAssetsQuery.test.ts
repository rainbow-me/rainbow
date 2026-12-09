import { beforeEach, expect, it, vi } from 'vitest';

import { NativeCurrencyKeys } from '@/features/currency/types';
import { ChainId } from '@/features/network/types/backendNetworks';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { fetchExternalToken } from './externalAssetsQuery';

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('@/graphql', () => ({ metadataClient: { externalToken: mocks.fetch } }));
vi.mock('@/react-query', () => ({ createQueryKey: vi.fn(), queryClient: {} }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({ getChainsNativeAsset: () => ({ 1: { address: 'eth' }, [SOLANA_CHAIN_ID]: { address: NATIVE_SOL_ADDRESS } }) }),
  },
}));
vi.mock('@/features/currency/utils/nativeDisplay', () => ({
  convertAmountAndPriceToNativeDisplay: () => ({ amount: '1', display: '$1' }),
}));
vi.mock('@/helpers/utilities', () => ({ convertAmountToPercentageDisplay: vi.fn() }));

beforeEach(() => {
  mocks.fetch.mockReset();
  mocks.fetch.mockResolvedValue({ token: { name: 'Token', symbol: 'TOKEN', decimals: 9, iconUrl: 'https://example.com/token.png' } });
});

it.each([
  { address: NATIVE_SOL_ADDRESS, chainId: SOLANA_CHAIN_ID, isNativeAsset: true },
  { address: 'So11111111111111111111111111111111111111112', chainId: SOLANA_CHAIN_ID, isNativeAsset: false },
  { address: 'eth', chainId: ChainId.mainnet, isNativeAsset: true },
])('preserves metadata and identifies native assets for $address on $chainId', async ({ address, chainId, isNativeAsset }) => {
  const result = await fetchExternalToken({ address, chainId, currency: NativeCurrencyKeys.USD });
  expect(mocks.fetch).toHaveBeenCalledWith({ address, chainId, currency: 'USD' }, { abortController: undefined });
  expect(result).toMatchObject({ address, chainId, isNativeAsset, icon_url: 'https://example.com/token.png' });
});
