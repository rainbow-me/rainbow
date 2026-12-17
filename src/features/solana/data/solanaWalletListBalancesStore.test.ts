import { address as solanaAddress, type Address as SolanaAddress } from '@solana/addresses';
import { type createBaseStore } from '@storesjs/stores';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type SolanaAssetId } from '@/__swaps__/types/assets';
import { type SupportedCurrencyKey } from '@/features/currency/supportedCurrencies';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { solanaAccountId, useAccountMetadataStore } from '@/features/wallet/data/stores/accountMetadataStore';
import { type RainbowWallet } from '@/features/wallet/types';
import { createUserAssetsStore } from '@/state/assets/createUserAssetsStore';
import { serializeUserAssetsState } from '@/state/assets/persistence';
import { getHiddenAssetsForAddress, useUserAssetsStore } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { rainbowStorage } from '@/state/internal/rainbowStorage';
import { useWalletsStore } from '@/state/wallets/walletsStore';

import { fetchSolanaBalances } from './fetchSolanaBalances';
import { useSolanaBalancesStore, type SolanaBalancesData } from './solanaBalancesStore';
import { useSolanaWalletListBalances } from './solanaWalletListBalancesStore';

vi.mock('@/features/solana/hooks/useIsSolanaEnabled', async () => ({
  useIsSolanaEnabled: (await import('@storesjs/stores')).createBaseStore(() => true),
}));
vi.mock('@/state/wallets/walletsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  const useWalletsStore = createBaseStore(() => ({ wallets: {}, selected: null, accountAddress: '' }));
  return { useWalletsStore, getAccountAddress: () => useWalletsStore.getState().accountAddress };
});
vi.mock('@/state/assets/createUserAssetsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  const { serializeUserAssetsState, deserializeUserAssetsState } = await import('@/state/assets/persistence');
  return {
    createUserAssetsStore: vi.fn((address: string) =>
      createBaseStore(() => ({ address, hiddenAssets: new Set<string>(), chainBalances: new Map(), userAssets: new Map() }), {
        storageKey: `userAssets_${address}`,
        version: 2,
        serializer: serializeUserAssetsState,
        deserializer: deserializeUserAssetsState,
        persistThrottleMs: 5000,
      })
    ),
  };
});
vi.mock('./fetchSolanaBalances', () => ({ fetchSolanaBalances: vi.fn(async () => null) }));

const SOLANA_ADDRESSES = [solanaAddress('11111111111111111111111111111111'), solanaAddress('EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS')];
const SOL = `${NATIVE_SOL_ADDRESS}_1399811149` as SolanaAssetId;
const SPL_ADDRESS = solanaAddress('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
const SPL: SolanaAssetId = `${SPL_ADDRESS}_${SOLANA_CHAIN_ID}`;
const flags = useIsSolanaEnabled as unknown as ReturnType<typeof createBaseStore<boolean>>;
let sequence = 0;
let wallet: RainbowWallet;
let stop: () => void;
const id = (index: number) => solanaAccountId(wallet.id, index);
const address = (index: number) => wallet.addresses[index].address as `0x${string}`;
const snapshot = (solanaAddress: SolanaAddress, currency: SupportedCurrencyKey, values: [SolanaAssetId, string][]): SolanaBalancesData => ({
  address: solanaAddress,
  currency,
  balances: new Map(
    values.map(([uniqueId, value]) => [
      uniqueId,
      {
        assetId: uniqueId,
        address: uniqueId === SOL ? NATIVE_SOL_ADDRESS : SPL_ADDRESS,
        chainId: SOLANA_CHAIN_ID,
        isNativeAsset: uniqueId === SOL,
        uniqueId,
        decimals: 9,
        balance: { amount: '1', display: '' },
        native: { balance: { amount: value, display: '' } },
      },
    ])
  ),
});
function select(index: number) {
  useWalletsStore.setState({ accountAddress: address(index) });
  // The same active-store transition used by the wallet screen.
  useUserAssetsStore.getState();
}

beforeEach(() => {
  vi.useFakeTimers();
  sequence += 1;
  wallet = {
    id: `wallet-${sequence}`,
    addresses: [0, 1, 2].map(index => ({ address: `0x${sequence}${index}`, index, visible: true })),
  } as RainbowWallet;
  flags.setState(true, true);
  userAssetsStoreManager.setState({ currency: 'USD' });
  useWalletsStore.setState({ wallets: { [wallet.id]: wallet }, selected: wallet, accountAddress: address(0) });
  useAccountMetadataStore.setState({
    accounts: Object.fromEntries(
      [0, 1].map(index => [
        id(index),
        {
          walletId: wallet.id,
          index,
          sourceEvmAddress: address(index),
          namespace: 'solana',
          address: SOLANA_ADDRESSES[index],
          version: 1,
        },
      ])
    ),
  });
  useSolanaBalancesStore.setState({
    balancesByAddressAndCurrency: {
      [`${SOLANA_ADDRESSES[0]}-USD`]: snapshot(SOLANA_ADDRESSES[0], 'USD', [
        [SOL, '50'],
        [SPL, '0.2'],
      ]),
      [`${SOLANA_ADDRESSES[0]}-EUR`]: snapshot(SOLANA_ADDRESSES[0], 'EUR', [
        [SOL, '45'],
        [SPL, '0.1'],
      ]),
      [`${SOLANA_ADDRESSES[1]}-USD`]: snapshot(SOLANA_ADDRESSES[1], 'USD', []),
    },
  });
  stop = useSolanaWalletListBalances.subscribe(() => undefined);
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

it('retains cached contributions through A → B → A, including an empty snapshot', () => {
  expect(useSolanaWalletListBalances.getState()).toEqual({ [id(0)]: '50.2', [id(1)]: '0' });
  select(1);
  expect(useSolanaWalletListBalances.getState()).toEqual({ [id(0)]: '50.2', [id(1)]: '0' });
  select(0);
  expect(useSolanaWalletListBalances.getState()).toEqual({ [id(0)]: '50.2', [id(1)]: '0' });
});

it('keeps hidden preferences scoped to each account before and after persistence', async () => {
  const cachedHoldings = useSolanaBalancesStore.getState().balancesByAddressAndCurrency;
  useUserAssetsStore.setState({ hiddenAssets: new Set([SOL]) });
  expect(useSolanaWalletListBalances.getState()[id(0)]).toBe('0.2');
  expect(rainbowStorage.get(`userAssets_${address(0)}`)).toBeUndefined();
  select(1);
  useUserAssetsStore.setState({ hiddenAssets: new Set([SPL]) });
  expect(useSolanaWalletListBalances.getState()[id(0)]).toBe('0.2');
  select(2);
  expect(useSolanaWalletListBalances.getState()[id(0)]).toBe('0.2');
  expect(useSolanaBalancesStore.getState().balancesByAddressAndCurrency).toBe(cachedHoldings);
  await vi.advanceTimersByTimeAsync(5000);
  select(0);
  expect(useSolanaWalletListBalances.getState()[id(0)]).toBe('0.2');
  useUserAssetsStore.setState({ hiddenAssets: new Set() });
  select(1);
  expect(useSolanaWalletListBalances.getState()[id(0)]).toBe('50.2');
});

it('reads persisted preferences for an inactive account without activating or fetching it', () => {
  const inactiveAddress = address(1);
  rainbowStorage.set(
    `userAssets_${inactiveAddress}`,
    serializeUserAssetsState({ state: { hiddenAssets: new Set([SOL]), chainBalances: new Map(), userAssets: new Map() }, version: 2 })
  );
  useSolanaBalancesStore.setState(state => ({
    balancesByAddressAndCurrency: {
      ...state.balancesByAddressAndCurrency,
      [`${SOLANA_ADDRESSES[1]}-USD`]: snapshot(SOLANA_ADDRESSES[1], 'USD', [
        [SOL, '7'],
        [SPL, '0.2'],
      ]),
    },
  }));
  const activeStore = useUserAssetsStore.getState();
  const calls = vi.mocked(createUserAssetsStore).mock.calls.length;
  vi.mocked(fetchSolanaBalances).mockClear();
  expect(useSolanaWalletListBalances.getState()[id(1)]).toBe('0.2');
  expect(getHiddenAssetsForAddress(inactiveAddress)).toEqual(new Set([SOL]));
  expect(useUserAssetsStore.getState()).toBe(activeStore);
  expect(createUserAssetsStore).toHaveBeenCalledTimes(calls);
  expect(fetchSolanaBalances).not.toHaveBeenCalled();
});

it('uses only the current currency and restores a cached currency without losing holdings', () => {
  userAssetsStoreManager.setState({ currency: 'EUR' });
  expect(useSolanaWalletListBalances.getState()).toEqual({ [id(0)]: '45.1' });
  userAssetsStoreManager.setState({ currency: 'GBP' });
  expect(useSolanaWalletListBalances.getState()).toEqual({});
  userAssetsStoreManager.setState({ currency: 'USD' });
  expect(useSolanaWalletListBalances.getState()).toEqual({ [id(0)]: '50.2', [id(1)]: '0' });
});

it('drops contributions when disabled, mappings are removed, or wallets are removed', () => {
  flags.setState(false, true);
  expect(useSolanaWalletListBalances.getState()).toEqual({});
  flags.setState(true, true);
  expect(useSolanaWalletListBalances.getState()[id(0)]).toBe('50.2');
  useAccountMetadataStore.setState(state => ({ accounts: { [id(1)]: state.accounts[id(1)] } }));
  expect(useSolanaWalletListBalances.getState()).toEqual({ [id(1)]: '0' });
  useWalletsStore.setState({ wallets: {} });
  expect(useSolanaWalletListBalances.getState()).toEqual({});
});

it('updates current hidden preferences and does not notify for metadata-only balance changes', () => {
  const listener = vi.fn();
  const unsubscribe = useSolanaWalletListBalances.subscribe(listener);
  useSolanaBalancesStore.setState(state => {
    const data = state.balancesByAddressAndCurrency[`${SOLANA_ADDRESSES[0]}-USD`];
    const balances = new Map(data.balances);
    const sol = balances.get(SOL);
    if (!sol) throw new Error('Expected cached SOL fixture');
    balances.set(SOL, { ...sol, name: 'New label' });
    return {
      balancesByAddressAndCurrency: { ...state.balancesByAddressAndCurrency, [`${SOLANA_ADDRESSES[0]}-USD`]: { ...data, balances } },
    };
  });
  expect(listener).not.toHaveBeenCalled();
  useUserAssetsStore.setState({ hiddenAssets: new Set([SOL, SPL]) });
  expect(useSolanaWalletListBalances.getState()[id(0)]).toBe('0');
  useUserAssetsStore.setState({ hiddenAssets: new Set() });
  expect(useSolanaWalletListBalances.getState()[id(0)]).toBe('50.2');
  unsubscribe();
});
