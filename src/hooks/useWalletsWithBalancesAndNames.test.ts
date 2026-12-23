import { beforeEach, expect, it, vi } from 'vitest';

import useWalletsWithBalancesAndNames from './useWalletsWithBalancesAndNames';

const state = vi.hoisted(() => ({
  currency: 'USD',
  hiddenAssetBalances: { '0xA': '10' },
  solana: {} as Record<string, string>,
  evm: {
    '0xa': { totalBalanceAmount: '100', totalBalanceDisplay: '$100' },
    '0xb': { totalBalanceAmount: '20', totalBalanceDisplay: '$20' },
  },
}));
vi.mock('react', () => ({ useMemo: (fn: () => unknown) => fn() }));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({
  userAssetsStoreManager: (selector: (value: typeof state) => unknown) => selector(state),
}));
vi.mock('@/state/wallets/walletsStore', () => ({
  useWallets: () => ({
    wallet: {
      id: 'wallet',
      addresses: [
        { address: '0xA', index: 0 },
        { address: '0xB', index: 1 },
        { address: '0xC', index: 2 },
      ],
    },
  }),
}));
vi.mock('./useWalletBalances', () => ({ useWalletBalances: () => ({ balances: state.evm }) }));
vi.mock('@/features/solana/data/solanaWalletListBalancesStore', () => ({ useSolanaWalletListBalances: () => state.solana }));
vi.mock('@/features/wallet/data/stores/accountMetadataStore', () => ({
  solanaAccountId: (wallet: string, index: number) => `${wallet}-${index}`,
}));
vi.mock('@/features/currency/utils/nativeDisplay', () => ({
  convertAmountToNativeDisplay: (value: string, currency: string) => `${currency} ${value}`,
}));

beforeEach(() => {
  state.currency = 'USD';
  state.solana = {};
});
it('adds the visible Solana subtotal once after subtracting the existing EVM hidden balance', () => {
  state.solana = { 'wallet-0': '50.2', 'wallet-1': '0', 'wallet-2': '7' };
  const accounts = useWalletsWithBalancesAndNames().wallet.addresses;
  expect(accounts.map(account => account.balancesMinusHiddenBalances)).toEqual(['USD 140.2', 'USD 20', undefined]);
  expect(accounts[0].balances).toBe(state.evm['0xa']);
});
it('preserves EVM-only values when no Solana snapshot is available or the flag is off', () => {
  expect(useWalletsWithBalancesAndNames().wallet.addresses.map(account => account.balancesMinusHiddenBalances)).toEqual([
    'USD 90',
    'USD 20',
    undefined,
  ]);
});
it('formats the combined subtotal in the selected currency', () => {
  state.currency = 'EUR';
  state.solana = { 'wallet-0': '45.1' };
  expect(useWalletsWithBalancesAndNames().wallet.addresses[0].balancesMinusHiddenBalances).toBe('EUR 135.1');
});
