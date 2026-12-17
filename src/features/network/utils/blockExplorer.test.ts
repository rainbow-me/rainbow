import { beforeEach, expect, it, vi } from 'vitest';

import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { openInBrowser } from '@/utils/openInBrowser';

import { getBlockExplorer, openAddressInBlockExplorer, openTokenInBlockExplorer } from './blockExplorer';

vi.mock('@/utils/openInBrowser', () => ({ openInBrowser: vi.fn() }));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      getDefaultChains: () => ({
        8453: { blockExplorers: { default: { name: 'Basescan', url: 'https://basescan.org' } } },
        [SOLANA_CHAIN_ID]: { blockExplorers: { default: { name: 'Solscan', url: 'https://solscan.io' } } },
      }),
    }),
  },
}));
beforeEach(() => vi.clearAllMocks());

it('retains EVM registry names and address/token paths', () => {
  expect(getBlockExplorer({ chainId: 8453 })).toBe('Basescan');
  openAddressInBlockExplorer({ address: '0xAbC', chainId: 8453 });
  openTokenInBlockExplorer({ address: '0xAbC', chainId: 8453 });
  expect(openInBrowser).toHaveBeenNthCalledWith(1, 'https://basescan.org/address/0xAbC');
  expect(openInBrowser).toHaveBeenNthCalledWith(2, 'https://basescan.org/token/0xAbC');
});

it('uses Solscan account/token paths and preserves base58 case', () => {
  const address = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
  expect(getBlockExplorer({ chainId: SOLANA_CHAIN_ID })).toBe('Solscan');
  openAddressInBlockExplorer({ address, chainId: SOLANA_CHAIN_ID });
  openTokenInBlockExplorer({ address, chainId: SOLANA_CHAIN_ID });
  expect(openInBrowser).toHaveBeenNthCalledWith(1, `https://solscan.io/account/${address}`);
  expect(openInBrowser).toHaveBeenNthCalledWith(2, `https://solscan.io/token/${address}`);
});
