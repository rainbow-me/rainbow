import { createBaseStore } from '@storesjs/stores';
import { type Address } from 'viem';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const wallets = vi.hoisted(() => ({ store: undefined as unknown as ReturnType<typeof createWalletsStore> }));
const infoClient = vi.hoisted(() => ({
  clearinghouseState: vi.fn(),
  frontendOpenOrders: vi.fn(),
  historicalOrders: vi.fn(),
  spotClearinghouseState: vi.fn(),
  userAbstraction: vi.fn(),
  userFills: vi.fn(),
}));

vi.mock('@/state/wallets/walletsStore', () => ({
  checkIfReadOnlyWallet: () => false,
  get useWalletsStore() {
    return wallets.store;
  },
}));
vi.mock('@/features/perps/constants', () => ({}));
vi.mock('@/features/perps/services/hyperliquid-info-client', () => ({ infoClient }));
vi.mock('@/features/perps/stores/hyperliquidDexStore', () => ({
  hyperliquidDexActions: { fetch: vi.fn(), getDexIds: () => [''] },
}));
vi.mock('@/features/perps/stores/hyperliquidMarketsStore', () => ({ hyperliquidMarketsActions: {} }));
vi.mock('@/features/wallet/data/loadWallet', () => ({ loadWallet: vi.fn() }));

const ADDRESS: Address = '0x0000000000000000000000000000000000000001';

function createWalletsStore(accountAddress: string) {
  return createBaseStore(() => ({ accountAddress: accountAddress as Address }));
}

async function loadStores() {
  vi.resetModules();
  const [{ useHyperliquidAccountStore }, { useHlOpenOrdersStore }, { useHlTradesStore }] = await Promise.all([
    import('./hyperliquidAccountStore'),
    import('./hlOpenOrdersStore'),
    import('./hlTradesStore'),
  ]);
  return {
    account: useHyperliquidAccountStore,
    openOrders: useHlOpenOrdersStore,
    trades: useHlTradesStore,
  };
}

type StoreName = keyof Awaited<ReturnType<typeof loadStores>>;

const cases: { store: StoreName; requests: (keyof typeof infoClient)[] }[] = [
  { store: 'account', requests: ['userAbstraction', 'spotClearinghouseState', 'clearinghouseState'] },
  { store: 'openOrders', requests: ['frontendOpenOrders'] },
  { store: 'trades', requests: ['historicalOrders', 'userFills'] },
];

describe('perps account stores', () => {
  beforeEach(() => {
    Object.values(infoClient).forEach(fn => fn.mockReset());
    infoClient.userAbstraction.mockResolvedValue('default');
    infoClient.spotClearinghouseState.mockResolvedValue({ balances: [] });
    infoClient.clearinghouseState.mockResolvedValue({ assetPositions: [], marginSummary: { accountValue: '0' }, withdrawable: '0' });
    infoClient.frontendOpenOrders.mockResolvedValue([]);
    infoClient.historicalOrders.mockResolvedValue([]);
    infoClient.userFills.mockResolvedValue([]);
  });

  it.each(cases)('$store store sends no Hyperliquid request before a wallet address is loaded', async ({ store }) => {
    wallets.store = createWalletsStore('');
    const stores = await loadStores();

    await expect(stores[store].getState().fetch(undefined, { force: true, throwOnError: true })).resolves.toBeNull();
    Object.values(infoClient).forEach(fn => expect(fn).not.toHaveBeenCalled());
  });

  it.each(cases)('$store store requests the selected wallet address', async ({ store, requests }) => {
    wallets.store = createWalletsStore(ADDRESS);
    const stores = await loadStores();

    await expect(stores[store].getState().fetch(undefined, { force: true, throwOnError: true })).resolves.not.toBeNull();
    requests.forEach(request => expect(infoClient[request].mock.calls[0]?.[0]).toMatchObject({ user: ADDRESS }));
  });
});
