import { address as solanaAddress } from '@solana/addresses';
import { type createBaseStore } from '@storesjs/stores';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { type SolanaAssetId } from '@/__swaps__/types/assets';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { type SolanaBalance, type SolanaBalances } from '@/features/solana/core/balances';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useIsSolanaEnabled } from '@/features/solana/hooks/useIsSolanaEnabled';
import { solanaAccountId, useAccountMetadataStore } from '@/features/wallet/data/stores/accountMetadataStore';
import { EncryptionType, type RainbowWallet } from '@/features/wallet/types';
import { EthereumWalletType } from '@/helpers/walletTypes';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useConnectedToAnvilStore } from '@/state/connectedToAnvil';
import { useWalletsStore } from '@/state/wallets/walletsStore';
import { deepEqual } from '@/worklets/comparisons';

import { fetchSolanaBalances } from './fetchSolanaBalances';
import {
  selectSolanaBalance,
  useSolanaBalanceList,
  useSolanaBalancesAddress,
  useSolanaBalancesStore,
  useSolanaWalletBalances,
} from './solanaBalancesStore';
import { useSolanaWalletBalance } from './solanaWalletBalanceStore';

const controls = vi.hoisted(() => ({ storeInstall: false }));
vi.mock('@/state/assets/userAssets', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useUserAssetsStore: createBaseStore(() => ({ hiddenAssets: new Set<string>() })) };
});
vi.mock('@/env', () => ({
  IS_DEV: false,
  IS_TEST: true,
  IS_PROD: false,
  get IS_STORE_INSTALL() {
    return controls.storeInstall;
  },
}));
vi.mock('@/features/solana/hooks/useIsSolanaEnabled', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useIsSolanaEnabled: createBaseStore(() => true) };
});
vi.mock('@/state/wallets/walletsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useWalletsStore: createBaseStore(() => ({ wallets: {}, selected: null, walletReady: false, accountAddress: '' })) };
});
vi.mock('./fetchSolanaBalances', () => ({ fetchSolanaBalances: vi.fn() }));

const evm = '0x0000000000000000000000000000000000000001';
const address = solanaAddress('EXzw16qKGtrWTaTd5gGG29FWSUDrTEDheh5ber156MNS');
const wallet: RainbowWallet = {
  id: 'balances-test',
  type: EthereumWalletType.mnemonic,
  name: 'Test',
  color: 0,
  imported: true,
  primary: true,
  encryptionType: EncryptionType.keychain,
  addresses: [{ address: evm, index: 0, label: 'Test', avatar: null, color: 0, visible: true }],
};
const flags = useIsSolanaEnabled as unknown as ReturnType<typeof createBaseStore<boolean>>;
const holding: SolanaBalance = {
  assetId: 'sol',
  address: NATIVE_SOL_ADDRESS,
  chainId: SOLANA_CHAIN_ID,
  isNativeAsset: true,
  uniqueId: `${NATIVE_SOL_ADDRESS}_1399811149` as SolanaAssetId,
  decimals: 9,
  balance: { amount: '0.0125', display: '' },
  native: { balance: { amount: '1.25', display: '' } },
};
const data: SolanaBalances = { address, currency: 'USD', balances: [holding] };
let unsubscribe: () => void;

beforeEach(() => {
  controls.storeInstall = false;
  useUserAssetsStore.setState({ hiddenAssets: new Set() });
  flags.setState(true, true);
  userAssetsStoreManager.setState({ currency: 'USD' });
  useWalletsStore.setState({ wallets: { [wallet.id]: structuredClone(wallet) }, selected: wallet, walletReady: true, accountAddress: evm });
  useAccountMetadataStore.setState({
    accounts: {
      [solanaAccountId(wallet.id, 0)]: {
        walletId: wallet.id,
        index: 0,
        sourceEvmAddress: evm,
        namespace: 'solana',
        address,
        version: 1,
      },
    },
  });
  vi.mocked(fetchSolanaBalances).mockReset().mockResolvedValue(data);
  useSolanaBalancesStore.setState({
    balancesByAddressAndCurrency: {},
    queryCache: {},
    lastFetchedAt: null,
  });
  unsubscribe = useSolanaWalletBalances.subscribe(() => undefined);
});
afterEach(() => {
  unsubscribe();
});

describe('isolated Solana balances lifecycle', () => {
  it('does not rescan accounts for unrelated wallet or metadata updates', () => {
    expect(useSolanaBalancesAddress.getState()).toBe(address);
    const currentWallet = useWalletsStore.getState().wallets[wallet.id];
    const findAccount = vi.spyOn(currentWallet.addresses, 'find');
    onTestFinished(() => findAccount.mockRestore());

    useWalletsStore.setState({
      selected: { ...currentWallet, name: 'Renamed wallet' },
      wallets: {
        [wallet.id]: { ...currentWallet, name: 'Renamed wallet' },
        other: { ...wallet, id: 'other', name: 'Other wallet' },
      },
    });
    expect(useSolanaBalancesAddress.getState()).toBe(address);

    const accounts = useAccountMetadataStore.getState().accounts;
    useAccountMetadataStore.setState({
      accounts: { ...accounts, [solanaAccountId('other', 0)]: { ...accounts[solanaAccountId(wallet.id, 0)], walletId: 'other' } },
    });
    expect(useSolanaBalancesAddress.getState()).toBe(address);
    expect(findAccount).not.toHaveBeenCalled();
  });
  it('fetches Solana balances while EVM is connected to Anvil', async () => {
    const previous = useConnectedToAnvilStore.getState().connectedToAnvil;
    onTestFinished(() => useConnectedToAnvilStore.setState({ connectedToAnvil: previous }));
    useConnectedToAnvilStore.setState({ connectedToAnvil: true });
    expect(useSolanaBalancesAddress.getState()).toBe(address);
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    expect(fetchSolanaBalances).toHaveBeenCalledWith(address, 'USD', expect.any(AbortController));
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map([[holding.uniqueId, holding]]));
  });
  it('fetches the enabled address, keeps failed refresh data, and does not turn failure into zero', async () => {
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    expect(fetchSolanaBalances).toHaveBeenCalledWith(address, 'USD', expect.any(AbortController));
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map([[holding.uniqueId, holding]]));
    const callsBeforeFailure = vi.mocked(fetchSolanaBalances).mock.calls.length;
    vi.mocked(fetchSolanaBalances).mockResolvedValue(null);
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map([[holding.uniqueId, holding]]));
    expect(useSolanaWalletBalances.getState().isLoading).toBe(false);
    expect(useSolanaBalancesStore.getState().status).toBe('success');
    expect(useSolanaBalancesStore.getState().error).toBeNull();
    expect(useSolanaBalancesStore.getState().isStale()).toBe(false);
    await useSolanaBalancesStore.getState().fetch();
    expect(fetchSolanaBalances).toHaveBeenCalledTimes(callsBeforeFailure + 1);
  });
  it('reports initial loading and stops loading after an initial failure', async () => {
    let completeRequest: (value: null) => void = () => undefined;
    const pending = new Promise<null>(resolve => {
      completeRequest = resolve;
    });
    vi.mocked(fetchSolanaBalances).mockReturnValue(pending);
    useSolanaBalancesStore.setState({
      balancesByAddressAndCurrency: {},
      queryCache: {},
      lastFetchedAt: null,
    });
    const request = useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    expect(useSolanaWalletBalances.getState().isLoading).toBe(true);
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
    expect(useSolanaBalanceList.getState()).toEqual([]);
    completeRequest(null);
    await request;
    expect(useSolanaWalletBalances.getState().isLoading).toBe(false);
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
    expect(useSolanaBalanceList.getState()).toEqual([]);
  });
  it.each([true, false])('treats a cached snapshot as available during initial refresh (funded: %s)', async funded => {
    const balances: SolanaBalance[] = funded
      ? [
          {
            assetId: 'sol',
            address: NATIVE_SOL_ADDRESS,
            chainId: SOLANA_CHAIN_ID,
            isNativeAsset: true,
            uniqueId: `${NATIVE_SOL_ADDRESS}_1399811149` as SolanaAssetId,
            decimals: 9,
            balance: { amount: '1', display: '' },
            native: { balance: { amount: '100', display: '' } },
          },
        ]
      : [];
    const snapshot = {
      ...data,
      balances: new Map(balances.map(balance => [balance.uniqueId, balance])),
    };
    let complete: (value: null) => void = () => undefined;
    vi.mocked(fetchSolanaBalances).mockReturnValue(
      new Promise(resolve => {
        complete = resolve;
      })
    );
    useSolanaBalancesStore.setState({
      balancesByAddressAndCurrency: { [`${address}-USD`]: snapshot },
      queryCache: {},
      lastFetchedAt: null,
    });
    await Promise.resolve();
    const selection = useSolanaWalletBalances.getState();
    const listener = vi.fn();
    onTestFinished(useSolanaWalletBalances.subscribe(listener));
    const request = useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    try {
      expect(useSolanaBalancesStore.getState().getStatus('isInitialLoad')).toBe(true);
      expect(useSolanaBalancesStore.getState().status).toBe('loading');
      expect(useSolanaWalletBalances.getState().data).toBe(snapshot);
      expect(useSolanaWalletBalances.getState().isLoading).toBe(false);
    } finally {
      complete(null);
      await request;
    }
    expect(useSolanaWalletBalances.getState().data).toBe(snapshot);
    expect(useSolanaWalletBalances.getState()).toBe(selection);
    expect(listener).not.toHaveBeenCalled();
  });
  it('does not notify the wallet selection when another currency snapshot changes', async () => {
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    await Promise.resolve();
    const selection = useSolanaWalletBalances.getState();
    const listener = vi.fn();
    onTestFinished(useSolanaWalletBalances.subscribe(listener));

    useSolanaBalancesStore.setState(state => ({
      balancesByAddressAndCurrency: {
        ...state.balancesByAddressAndCurrency,
        [`${address}-EUR`]: { ...data, currency: 'EUR', balances: new Map([[holding.uniqueId, holding]]) },
      },
    }));

    await Promise.resolve();
    expect(useSolanaWalletBalances.getState()).toBe(selection);
    expect(listener).not.toHaveBeenCalled();
  });
  it('ignores an in-flight response after the selected account changes', async () => {
    let complete: (value: SolanaBalances) => void = () => undefined;
    vi.mocked(fetchSolanaBalances).mockImplementationOnce(
      () =>
        new Promise(resolve => {
          complete = resolve;
        })
    );
    const request = useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    await vi.waitFor(() => expect(fetchSolanaBalances).toHaveBeenCalled());
    useWalletsStore.setState({ accountAddress: '0x0000000000000000000000000000000000000002' });
    complete(data);
    await request;
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
    expect(useSolanaBalanceList.getState()).toEqual([]);
  });
  it('hides old results immediately on account or currency changes', async () => {
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    useWalletsStore.setState({ accountAddress: '0x0000000000000000000000000000000000000002' });
    expect(useSolanaBalancesAddress.getState()).toBeNull();
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
    expect(useSolanaBalanceList.getState()).toEqual([]);
    let complete: (value: SolanaBalances) => void = () => undefined;
    vi.mocked(fetchSolanaBalances).mockReturnValue(
      new Promise(resolve => {
        complete = resolve;
      })
    );
    useWalletsStore.setState({ accountAddress: evm });
    userAssetsStoreManager.setState({ currency: 'EUR' });
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
    expect(useSolanaBalanceList.getState()).toEqual([]);
    try {
      await vi.waitFor(() => expect(useSolanaWalletBalances.getState().isLoading).toBe(true));
      expect(fetchSolanaBalances).toHaveBeenCalledWith(address, 'EUR', expect.any(AbortController));
    } finally {
      complete({ ...data, currency: 'EUR' });
    }
    await vi.waitFor(() => expect(useSolanaWalletBalances.getState().data?.currency).toBe('EUR'));
  });
  it('restores cached USD balances after USD → EUR → USD within the freshness window without refetching', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const balance: SolanaBalance = {
      assetId: 'sol',
      address: NATIVE_SOL_ADDRESS,
      chainId: SOLANA_CHAIN_ID,
      isNativeAsset: true,
      uniqueId: `${NATIVE_SOL_ADDRESS}_1399811149` as SolanaAssetId,
      name: 'Solana',
      symbol: 'SOL',
      decimals: 9,
      balance: { amount: '1', display: '' },
      native: { balance: { amount: '100', display: '' } },
    };
    vi.mocked(fetchSolanaBalances).mockImplementation(async (_, currency) => {
      const value = currency === 'USD' ? '100' : '90';
      return { ...data, currency, balances: [{ ...balance, native: { balance: { amount: value, display: '' } } }] };
    });
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map([[balance.uniqueId, balance]]));
    const callsBeforeSwitch = vi.mocked(fetchSolanaBalances).mock.calls.length;

    userAssetsStoreManager.setState({ currency: 'EUR' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(
      new Map([[balance.uniqueId, { ...balance, native: { balance: { amount: '90', display: '' } } }]])
    );
    expect(selectSolanaBalance(useSolanaWalletBalances.getState(), balance.uniqueId)?.native.balance.amount).toBe('90');
    expect(fetchSolanaBalances).toHaveBeenCalledTimes(callsBeforeSwitch + 1);

    userAssetsStoreManager.setState({ currency: 'USD' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map([[balance.uniqueId, balance]]));
    expect(selectSolanaBalance(useSolanaWalletBalances.getState(), balance.uniqueId)?.native.balance.amount).toBe('100');
    expect(useSolanaBalanceList.getState()).toEqual([{ uniqueId: balance.uniqueId, native: { balance: { amount: '100' } } }]);
    expect(fetchSolanaBalances).toHaveBeenCalledTimes(callsBeforeSwitch + 1);
  });
  it('makes no requests while flag-off, even through manual fetch, and clears visible holdings', async () => {
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    flags.setState(false, true);
    vi.mocked(fetchSolanaBalances).mockClear();
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    await useSolanaBalancesStore.getState().fetch({ address, currency: 'USD' }, { force: true });
    expect(fetchSolanaBalances).not.toHaveBeenCalled();
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
    expect(useSolanaBalanceList.getState()).toEqual([]);
    expect(useSolanaWalletBalances.getState().isLoading).toBe(false);
  });
  it('allows store installs only while the Solana flag is enabled', async () => {
    controls.storeInstall = true;
    useWalletsStore.setState({ wallets: { [wallet.id]: { ...wallet } } });
    expect(useSolanaBalancesAddress.getState()).toBe(address);
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    expect(fetchSolanaBalances).toHaveBeenCalledWith(address, 'USD', expect.any(AbortController));
    flags.setState(false, true);
    vi.mocked(fetchSolanaBalances).mockClear();
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    expect(fetchSolanaBalances).not.toHaveBeenCalled();
    expect(useSolanaBalancesAddress.getState()).toBeNull();
  });
  it('reads mapped balances without signing eligibility checks and disables removed mappings', async () => {
    useWalletsStore.setState({
      walletReady: false,
      wallets: {
        [wallet.id]: {
          ...wallet,
          type: EthereumWalletType.readOnly,
          damaged: true,
          addresses: wallet.addresses.map(account => ({ ...account, visible: false })),
        },
      },
    });
    expect(useSolanaBalancesAddress.getState()).toBe(address);
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    expect(fetchSolanaBalances).toHaveBeenCalledWith(address, 'USD', expect.any(AbortController));
    useAccountMetadataStore.setState({ accounts: {} });
    expect(useSolanaBalancesAddress.getState()).toBeNull();
  });
});

it('uses zero only in the list projection when a holding has no valuation', async () => {
  const unvalued = { ...holding, native: { balance: { display: '$0.00' } } };
  vi.mocked(fetchSolanaBalances).mockResolvedValue({ ...data, balances: [unvalued] });
  await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });

  expect(useSolanaBalanceList.getState()).toEqual([{ uniqueId: holding.uniqueId, native: { balance: { amount: '0' } } }]);
  expect(selectSolanaBalance(useSolanaWalletBalances.getState(), holding.uniqueId)).toBe(unvalued);
  expect(useSolanaWalletBalances.getState().data?.balances.get(holding.uniqueId)?.native.balance.amount).toBeUndefined();
});

it('isolates rows and updates list placement only for IDs or values', async () => {
  await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
  const sol: SolanaBalance = {
    assetId: 'sol',
    address: NATIVE_SOL_ADDRESS,
    chainId: SOLANA_CHAIN_ID,
    isNativeAsset: true,
    uniqueId: `${NATIVE_SOL_ADDRESS}_1399811149` as SolanaAssetId,
    name: 'Solana',
    symbol: 'SOL',
    decimals: 9,
    balance: { amount: '1', display: '' },
    native: { balance: { amount: '100', display: '' } },
  };
  const bonk: SolanaBalance = {
    assetId: 'bonk',
    address: solanaAddress('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'),
    chainId: SOLANA_CHAIN_ID,
    isNativeAsset: false,
    uniqueId: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263_1399811149' as SolanaAssetId,
    name: 'Bonk',
    symbol: 'BONK',
    decimals: 5,
    balance: { amount: '1000', display: '' },
    native: { balance: { amount: '1', display: '' } },
  };
  async function publish(balances: SolanaBalance[]) {
    vi.mocked(fetchSolanaBalances).mockResolvedValue({ ...data, balances });
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
  }
  await publish([sol, bonk]);
  const indexed = useSolanaWalletBalances.getState().data;
  expect(indexed?.balances).toBeInstanceOf(Map);
  expect(indexed?.balances.size).toBe(2);
  expect(selectSolanaBalance(useSolanaWalletBalances.getState(), sol.uniqueId)).toBe(sol);
  expect(selectSolanaBalance(useSolanaWalletBalances.getState(), bonk.uniqueId)).toBe(bonk);
  expect(selectSolanaBalance(useSolanaWalletBalances.getState(), bonk.uniqueId.toLowerCase())).toBeUndefined();
  expect(useSolanaBalanceList.getState()).toEqual([
    { uniqueId: sol.uniqueId, native: { balance: { amount: '100' } } },
    { uniqueId: bonk.uniqueId, native: { balance: { amount: '1' } } },
  ]);
  const listChanged = vi.fn();
  const solChanged = vi.fn();
  const bonkChanged = vi.fn();
  const stops = [
    useSolanaBalanceList.subscribe(listChanged),
    useSolanaWalletBalances.subscribe(state => selectSolanaBalance(state, sol.uniqueId), solChanged, { equalityFn: deepEqual }),
    useSolanaWalletBalances.subscribe(state => selectSolanaBalance(state, bonk.uniqueId), bonkChanged, { equalityFn: deepEqual }),
  ];
  try {
    const originalList = useSolanaBalanceList.getState();
    expect(useSolanaBalanceList.getState()).toBe(originalList);
    await publish(structuredClone([sol, bonk]));
    expect(useSolanaBalanceList.getState()).toBe(originalList);
    expect(listChanged).not.toHaveBeenCalled();
    expect(solChanged).not.toHaveBeenCalled();
    expect(bonkChanged).not.toHaveBeenCalled();

    await publish([{ ...sol, icon_url: 'https://example.com/sol.png' }, { ...bonk }]);
    expect(useSolanaBalanceList.getState()).toBe(originalList);
    expect(listChanged).not.toHaveBeenCalled();
    expect(solChanged).toHaveBeenCalledTimes(1);
    solChanged.mockClear();
    sol.icon_url = 'https://example.com/sol.png';

    sol.native = { ...sol.native, price: { amount: 120, display: '$120.00' } };
    await publish([{ ...sol }, { ...bonk }]);
    expect(useSolanaBalanceList.getState()).toBe(originalList);
    expect(listChanged).not.toHaveBeenCalled();
    expect(solChanged).toHaveBeenCalledTimes(1);
    expect(bonkChanged).not.toHaveBeenCalled();
    solChanged.mockClear();

    sol.native = { ...sol.native, balance: { ...sol.native.balance, display: '$100.00' } };
    await publish([{ ...sol }, { ...bonk }]);
    expect(useSolanaBalanceList.getState()).toBe(originalList);
    expect(listChanged).not.toHaveBeenCalled();
    expect(solChanged).toHaveBeenCalledTimes(1);
    expect(bonkChanged).not.toHaveBeenCalled();
    solChanged.mockClear();

    const updatedBonk = { ...bonk, balance: { amount: '2000', display: '' }, native: { balance: { amount: '2', display: '' } } };
    await publish([{ ...sol }, updatedBonk]);
    expect(useSolanaBalanceList.getState()).not.toBe(originalList);
    expect(listChanged).toHaveBeenCalledTimes(1);
    expect(solChanged).not.toHaveBeenCalled();
    expect(bonkChanged).toHaveBeenCalledTimes(1);

    await publish([{ ...updatedBonk }, { ...sol }]);
    expect(listChanged).toHaveBeenCalledTimes(2);
    expect(solChanged).not.toHaveBeenCalled();
    expect(bonkChanged).toHaveBeenCalledTimes(1);

    await publish([{ ...sol }]);
    expect(listChanged).toHaveBeenCalledTimes(3);
    expect(solChanged).not.toHaveBeenCalled();
    expect(bonkChanged).toHaveBeenLastCalledWith(undefined, updatedBonk);

    flags.setState(false, true);
    expect(useSolanaBalanceList.getState()).toEqual([]);
    await vi.waitFor(() => expect(solChanged).toHaveBeenLastCalledWith(undefined, sol));
  } finally {
    stops.forEach(stop => stop());
  }
});

describe('Solana balance persistence', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('restores indexed balances and list placement offline even after query-cache expiry, then refreshes them', async () => {
    const balance: SolanaBalance = {
      assetId: 'sol',
      address: NATIVE_SOL_ADDRESS,
      chainId: SOLANA_CHAIN_ID,
      isNativeAsset: true,
      uniqueId: `${NATIVE_SOL_ADDRESS}_1399811149` as SolanaAssetId,
      name: 'Solana',
      symbol: 'SOL',
      decimals: 9,
      balance: { amount: '1', display: '' },
      native: { balance: { amount: '100', display: '' } },
    };
    vi.mocked(fetchSolanaBalances).mockResolvedValue({ ...data, balances: [balance] });
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    const { name, storage, version } = useSolanaBalancesStore.persist.getOptions();
    if (!name || !storage) throw new Error('Solana balance persistence is not configured');
    await vi.advanceTimersByTimeAsync(5000);
    const saved = await storage.getItem(name);
    expect(saved?.state.balancesByAddressAndCurrency[`${address}-USD`].balances).toBeInstanceOf(Map);
    expect(saved?.state.balancesByAddressAndCurrency[`${address}-USD`].balances.get(balance.uniqueId)).toEqual(balance);
    expect(saved?.state.balancesByAddressAndCurrency[`${address}-USD`].balances.get(balance.uniqueId)).not.toBe(balance);

    vi.setSystemTime(Date.now() + 8 * 24 * 60 * 60 * 1000);
    unsubscribe();
    useSolanaBalancesStore.setState({
      balancesByAddressAndCurrency: {},
      queryCache: {},
      lastFetchedAt: null,
    });
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
    await storage.setItem(name, { ...useSolanaBalancesStore.getState(), ...saved?.state }, version);
    await vi.advanceTimersByTimeAsync(5000);
    await useSolanaBalancesStore.persist.rehydrate();
    expect(selectSolanaBalance(useSolanaWalletBalances.getState(), balance.uniqueId)).toEqual(balance);
    expect(useSolanaBalanceList.getState()).toEqual([{ uniqueId: balance.uniqueId, native: { balance: { amount: '100' } } }]);

    vi.mocked(fetchSolanaBalances).mockClear().mockResolvedValue(null);
    onTestFinished(useSolanaWalletBalances.subscribe(() => undefined));
    await vi.waitFor(() => expect(fetchSolanaBalances).toHaveBeenCalledWith(address, 'USD', expect.any(AbortController)));
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map([[balance.uniqueId, balance]]));

    userAssetsStoreManager.setState({ currency: 'EUR' });
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
    userAssetsStoreManager.setState({ currency: 'USD' });
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map([[balance.uniqueId, balance]]));
    flags.setState(false, true);
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
    vi.mocked(fetchSolanaBalances).mockResolvedValue({ ...data, balances: [] });
    flags.setState(true, true);
    await vi.waitFor(() => expect(useSolanaBalancesAddress.getState()).toBe(address));
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    await vi.waitFor(() => expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map()));
    expect(useSolanaBalanceList.getState()).toEqual([]);
  });

  it('restores each address independently and hides persisted balances for removed wallets', async () => {
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    const otherAddress = solanaAddress('11111111111111111111111111111111');
    const mappings = useAccountMetadataStore.getState().accounts;
    const otherHolding = { ...holding, balance: { amount: '0.02', display: '' }, native: { balance: { amount: '2', display: '' } } };
    vi.mocked(fetchSolanaBalances).mockResolvedValue({ ...data, address: otherAddress, balances: [otherHolding] });
    useAccountMetadataStore.setState({
      accounts: { [solanaAccountId(wallet.id, 0)]: { ...mappings[solanaAccountId(wallet.id, 0)], address: otherAddress } },
    });
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
    await useSolanaBalancesStore.getState().fetch(undefined, { staleTime: 0 });
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map([[otherHolding.uniqueId, otherHolding]]));

    const { name, storage, version } = useSolanaBalancesStore.persist.getOptions();
    if (!name || !storage) throw new Error('Solana balance persistence is not configured');
    await vi.advanceTimersByTimeAsync(5000);
    const saved = await storage.getItem(name);
    unsubscribe();
    useSolanaBalancesStore.setState({
      balancesByAddressAndCurrency: {},
      queryCache: {},
      lastFetchedAt: null,
    });
    await storage.setItem(name, { ...useSolanaBalancesStore.getState(), ...saved?.state }, version);
    await vi.advanceTimersByTimeAsync(5000);
    await useSolanaBalancesStore.persist.rehydrate();
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map([[otherHolding.uniqueId, otherHolding]]));
    vi.mocked(fetchSolanaBalances).mockResolvedValue(null);
    onTestFinished(useSolanaWalletBalances.subscribe(() => undefined));
    useAccountMetadataStore.setState({ accounts: mappings });
    expect(useSolanaWalletBalances.getState().data?.balances).toEqual(new Map([[holding.uniqueId, holding]]));
    useWalletsStore.setState({ wallets: {} });
    expect(useSolanaWalletBalances.getState().data).toBeUndefined();
  });
});

describe('Solana wallet subtotal for the selected currency', () => {
  beforeEach(() => {
    onTestFinished(useSolanaWalletBalance.subscribe(() => undefined));
  });

  it('omits Solana until the selected currency succeeds, including repeated failures and successful empty results', async () => {
    await useSolanaBalancesStore.getState().fetch(undefined, { force: true });
    expect(useSolanaWalletBalance.getState()).toBe('1.25');
    vi.mocked(fetchSolanaBalances).mockResolvedValue(null);
    userAssetsStoreManager.setState({ currency: 'EUR' });
    expect(useSolanaWalletBalance.getState()).toBeUndefined();
    for (let attempt = 0; attempt < 2; attempt++) {
      await useSolanaBalancesStore.getState().fetch(undefined, { force: true });
      expect(useSolanaWalletBalance.getState()).toBeUndefined();
    }
    expect(useSolanaBalancesStore.getState().balancesByAddressAndCurrency[`${address}-USD`].balances.get(holding.uniqueId)).toEqual(
      holding
    );

    vi.mocked(fetchSolanaBalances).mockResolvedValue({
      ...data,
      currency: 'EUR',
      balances: [{ ...holding, native: { balance: { amount: '1.1', display: '€1.10' } } }],
    });
    await useSolanaBalancesStore.getState().fetch(undefined, { force: true });
    expect(useSolanaWalletBalance.getState()).toBe('1.1');
    vi.mocked(fetchSolanaBalances).mockResolvedValue({ ...data, currency: 'EUR', balances: [] });
    await useSolanaBalancesStore.getState().fetch(undefined, { force: true });
    expect(useSolanaWalletBalance.getState()).toBe('0');
  });

  it('restores matching currency caches immediately and retains them after failed refreshes', async () => {
    await useSolanaBalancesStore.getState().fetch(undefined, { force: true });
    userAssetsStoreManager.setState({ currency: 'EUR' });
    vi.mocked(fetchSolanaBalances).mockResolvedValue({
      ...data,
      currency: 'EUR',
      balances: [{ ...holding, native: { balance: { amount: '1.1', display: '€1.10' } } }],
    });
    await useSolanaBalancesStore.getState().fetch(undefined, { force: true });
    vi.mocked(fetchSolanaBalances).mockResolvedValue(null);
    for (const [currency, expected] of [
      ['USD', '1.25'],
      ['EUR', '1.1'],
    ] as const) {
      userAssetsStoreManager.setState({ currency });
      expect(useSolanaWalletBalance.getState()).toBe(expected);
      await useSolanaBalancesStore.getState().fetch(undefined, { force: true });
      expect(useSolanaWalletBalance.getState()).toBe(expected);
    }
  });

  it('never uses a different account snapshot and removes the subtotal when disabled', async () => {
    await useSolanaBalancesStore.getState().fetch(undefined, { force: true });
    vi.mocked(fetchSolanaBalances).mockResolvedValue(null);
    const accounts = useAccountMetadataStore.getState().accounts;
    useAccountMetadataStore.setState({
      accounts: {
        ...accounts,
        [solanaAccountId(wallet.id, 0)]: {
          ...accounts[solanaAccountId(wallet.id, 0)],
          address: solanaAddress('11111111111111111111111111111111'),
        },
      },
    });
    expect(useSolanaWalletBalance.getState()).toBeUndefined();
    useAccountMetadataStore.setState({ accounts });
    expect(useSolanaWalletBalance.getState()).toBe('1.25');
    flags.setState(false, true);
    expect(useSolanaWalletBalance.getState()).toBeUndefined();
  });
});
