import { arc, mainnet } from 'viem/chains';
import { beforeEach, expect, it, vi } from 'vitest';

import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import networkFixture from '../__fixtures__/networks.json';
import { chainAnvil, ChainId, type BackendNetwork } from '../types/backendNetworks';
import { isEvmChainId } from '../types/supportedChainId';
import { getEvmMainnetChainIds, getEvmNetworks, getEvmSupportedChainIds, getViemChain, isEvmNetwork } from '../utils/evmNetwork';
import { useBackendNetworksStore } from './backendNetworksStore';

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), isTest: false, connectedToAnvil: false }));
vi.mock('@/env', () => ({
  get IS_TEST() {
    return mocks.isTest;
  },
  RPC_PROXY_API_KEY: 'test-key',
  IS_DEV: false,
  IS_PROD: false,
}));
vi.mock('../api/fetchBackendNetworks', () => ({ fetchBackendNetworks: mocks.fetch }));
vi.mock('../constants/networks.json', () => import('../__fixtures__/networks.json'));
vi.mock('@/state/connectedToAnvil', () => ({
  useConnectedToAnvilStore: { getState: () => ({ connectedToAnvil: mocks.connectedToAnvil }) },
}));

// Ethereum and Solana captured from staging metadata with includeSolana on December 23.
const SOLANA_NETWORK = networkFixture.networks.find(network => network.id === String(SOLANA_CHAIN_ID)) as BackendNetwork<
  typeof SOLANA_CHAIN_ID
>;
const initial = useBackendNetworksStore.getState().backendNetworks;
const ethereum = initial.find(network => network.id === '1') as BackendNetwork;

beforeEach(() => {
  mocks.isTest = false;
  mocks.connectedToAnvil = false;
  mocks.fetch.mockReset();
  useBackendNetworksStore.setState({ backendNetworks: [{ ...ethereum }, SOLANA_NETWORK] });
});

it('loads the generated backend snapshot without storing a second chain representation', () => {
  expect(initial).toContainEqual(SOLANA_NETWORK);
  expect(initial.every(network => !network.internal)).toBe(true);
  const state = useBackendNetworksStore.getState();
  expect(state.getChainsName()[SOLANA_CHAIN_ID]).toBe('solana');
  expect(state.getChainsIdByName().solana).toBe(SOLANA_CHAIN_ID);
  expect(state.getChainsNativeAsset()[SOLANA_CHAIN_ID]).toMatchObject({ symbol: 'SOL', decimals: 9 });
  expect(state.getDefaultChains()[SOLANA_CHAIN_ID]).toMatchObject({
    id: SOLANA_CHAIN_ID,
    name: 'Solana',
    nativeCurrency: { symbol: 'SOL' },
  });
  expect(state.getSupportedChainIds()).toEqual([ChainId.mainnet, SOLANA_CHAIN_ID]);
  expect(state.getDefaultChains()).toBe(state.getDefaultChains());
  expect(state.backendNetworks).toHaveLength(2);
});

it('uses capability flags across both ecosystems while EVM boundaries exclude Solana', () => {
  const state = useBackendNetworksStore.getState();
  expect(state.getSupportedAssetsChainIds()).not.toContain(SOLANA_CHAIN_ID);
  expect(state.filterChainIdsByService(services => services.tokenSearch.enabled)).not.toContain(SOLANA_CHAIN_ID);
  expect(state.getTokenSearchSupportedChainIds()).not.toContain(SOLANA_CHAIN_ID);
  expect(state.getTransactionsSupportedChainIds()).not.toContain(SOLANA_CHAIN_ID);
  expect(state.getSupportedPositionsChainIds()).not.toContain(SOLANA_CHAIN_ID);
  expect(state.getTokenLauncherSupportedChainIds()).not.toContain(SOLANA_CHAIN_ID);
  expect(state.getMeteorologySupportedChainIds()).not.toContain(SOLANA_CHAIN_ID);
  expect(state.getSponsorshipEligibleChainIds()).not.toContain(SOLANA_CHAIN_ID);
  expect(state.getSupportedChainIds().filter(isEvmChainId)).toEqual([ChainId.mainnet]);
  expect(
    state
      .getSupportedChains()
      .filter(isEvmNetwork)
      .map(network => network.id)
  ).toEqual([ChainId.mainnet]);
  expect(state.getChainGasUnits(SOLANA_CHAIN_ID)).toEqual(SOLANA_NETWORK.gasUnits);
  expect(state.getChainDefaultRpc(SOLANA_CHAIN_ID)).toBe(SOLANA_NETWORK.defaultRPC.url + 'test-key');
});

it('preserves EVM RPC proxying, contracts, gas defaults and the Anvil override', () => {
  const state = useBackendNetworksStore.getState();
  expect(getViemChain(ChainId.mainnet)).toMatchObject({
    id: ChainId.mainnet,
    contracts: mainnet.contracts,
    rpcUrls: { default: { http: [ethereum.defaultRPC.url + 'test-key'] } },
  });
  expect(state.getChainGasUnits(ChainId.mainnet)).toEqual(ethereum.gasUnits);
  mocks.connectedToAnvil = true;
  // Invalidate the parameterized RPC selector as a backend fetch would.
  useBackendNetworksStore.setState({ backendNetworks: [{ ...ethereum }, SOLANA_NETWORK] });
  expect(state.getChainDefaultRpc(ChainId.mainnet)).toBe(chainAnvil.rpcUrls.default.http[0]);
});

it('refreshes backend EVM and Solana metadata, including capabilities and authenticated RPC URLs', async () => {
  const fetchedEthereum = {
    ...ethereum,
    label: 'Fetched Ethereum',
    defaultRPC: { ...ethereum.defaultRPC, url: 'https://rpc.test/fetched/' },
  };
  const solana = {
    ...SOLANA_NETWORK,
    label: 'Backend Solana',
    defaultRPC: { url: 'https://rpc.rainbow.me/v2/1399811149/', enabledDevices: ['APP'] },
    enabledServices: { ...SOLANA_NETWORK.enabledServices, addys: { ...SOLANA_NETWORK.enabledServices.addys, transactions: true } },
  };
  mocks.fetch.mockResolvedValue({ networks: [fetchedEthereum, solana] });
  await useBackendNetworksStore.getState().fetch(undefined, { staleTime: 0 });
  const state = useBackendNetworksStore.getState();
  expect(state.getDefaultChains()[ChainId.mainnet].name).toBe('Fetched Ethereum');
  expect(state.getChainDefaultRpc(ChainId.mainnet)).toBe('https://rpc.test/fetched/test-key');
  expect(state.getDefaultChains()[SOLANA_CHAIN_ID].name).toBe('Backend Solana');
  expect(state.getSupportedChainIds().filter(id => id === SOLANA_CHAIN_ID)).toHaveLength(1);
  expect(state.getTransactionsSupportedChainIds()).toContain(SOLANA_CHAIN_ID);
  expect(state.getChainDefaultRpc(SOLANA_CHAIN_ID)).toBe('https://rpc.rainbow.me/v2/1399811149/test-key');
});

const cachedEthereum = { ...ethereum, label: 'Cached Ethereum', defaultRPC: { ...ethereum.defaultRPC, url: 'https://rpc.test/cached/' } };

it.each([
  { cached: [cachedEthereum], expected: [cachedEthereum] },
  { cached: [cachedEthereum, SOLANA_NETWORK], expected: [cachedEthereum, SOLANA_NETWORK] },
  { cached: [cachedEthereum, { ...SOLANA_NETWORK, internal: true }], expected: [cachedEthereum] },
])('prepares hydrated networks and retains them after a failed fetch ($cached)', async ({ cached, expected }) => {
  const persist = useBackendNetworksStore.persist;
  if (!persist) throw new Error('Missing network persistence');
  const { name, storage, version } = persist.getOptions();
  if (!name || !storage) throw new Error('Missing network persistence');
  await storage.setItem(name, { ...useBackendNetworksStore.getState(), backendNetworks: cached }, version);
  await persist.rehydrate();
  expect(useBackendNetworksStore.getState().backendNetworks).toEqual(expected);
  const before = useBackendNetworksStore.getState().getDefaultChains();
  expect(before[ChainId.mainnet].name).toBe('Cached Ethereum');
  expect(useBackendNetworksStore.getState().getChainDefaultRpc(ChainId.mainnet)).toBe('https://rpc.test/cached/test-key');
  mocks.fetch.mockRejectedValue(new Error('Offline'));
  await useBackendNetworksStore.getState().fetch(undefined, { staleTime: 0 });
  expect(useBackendNetworksStore.getState().getDefaultChains()).toBe(before);
  expect(useBackendNetworksStore.getState().backendNetworks).toEqual(expected);
});

it('does not inject Solana when the backend omits it or marks it internal', async () => {
  for (const networks of [[ethereum], [ethereum, { ...SOLANA_NETWORK, internal: true }]]) {
    mocks.fetch.mockResolvedValue({ networks: [...networks, { ...ethereum, id: '999', internal: true }] });
    await useBackendNetworksStore.getState().fetch(undefined, { staleTime: 0 });
    const state = useBackendNetworksStore.getState();
    expect(state.backendNetworks).toEqual([ethereum]);
    expect(state.getSupportedChainIds()).toEqual([ChainId.mainnet]);
  }
});

it('keeps test-mode Anvil networks in the derived chain list', () => {
  mocks.isTest = true;
  expect(useBackendNetworksStore.getState().getSupportedChainIds()).toContain(ChainId.anvil);
  expect(useBackendNetworksStore.getState().getSupportedChainIds()).toContain(ChainId.anvilOptimism);
});

it('rejects Solana at the Ethereum client boundary', () => {
  expect(() => getViemChain(SOLANA_CHAIN_ID)).toThrow('Ethereum client cannot use network');
});

it('keeps EVM list boundaries separate from service capabilities and reads refreshed metadata', () => {
  const sepolia = { ...ethereum, id: String(ChainId.sepolia), testnet: true };
  const withoutHistory = {
    ...ethereum,
    enabledServices: { ...ethereum.enabledServices, addys: { ...ethereum.enabledServices.addys, transactions: false } },
  };
  useBackendNetworksStore.setState({ backendNetworks: [withoutHistory, sepolia, SOLANA_NETWORK] });
  expect(getEvmSupportedChainIds()).toEqual([ChainId.mainnet, ChainId.sepolia]);
  expect(getEvmMainnetChainIds()).toEqual([ChainId.mainnet]);
  expect(getEvmNetworks().map(network => network.id)).toEqual([ChainId.mainnet, ChainId.sepolia]);
  expect(useBackendNetworksStore.getState().getTransactionsSupportedChainIds()).toEqual([]);

  useBackendNetworksStore.setState({ backendNetworks: [sepolia, SOLANA_NETWORK] });
  expect(getEvmSupportedChainIds()).toEqual([ChainId.sepolia]);
  expect(getEvmMainnetChainIds()).toEqual([]);
  expect(getEvmNetworks().map(network => network.id)).toEqual([ChainId.sepolia]);
});

it('refreshes gas units while preserving EVM fallback and backend Solana values', () => {
  const getGasUnits = useBackendNetworksStore.getState().getChainGasUnits;
  expect(getGasUnits()).toEqual(ethereum.gasUnits);
  expect(getGasUnits(ChainId.polygon)).toEqual(ethereum.gasUnits);
  expect(getGasUnits(SOLANA_CHAIN_ID)).toEqual(SOLANA_NETWORK.gasUnits);

  const gasUnits = { ...ethereum.gasUnits, basic: { ...ethereum.gasUnits.basic, swap: '300000' } };
  useBackendNetworksStore.setState({ backendNetworks: [{ ...ethereum, gasUnits }, SOLANA_NETWORK] });
  expect(getGasUnits(ChainId.mainnet)).toEqual(gasUnits);
  expect(getGasUnits(ChainId.polygon)).toEqual(gasUnits);
  expect(getGasUnits(SOLANA_CHAIN_ID)).toEqual(SOLANA_NETWORK.gasUnits);
});

it.each([undefined, '0x0000000000000000000000000000000000000001' as const])(
  'preserves native ERC-20 simulation metadata alongside Solana (%s)',
  erc20Address => {
    const arcNetwork = { ...ethereum, id: String(arc.id), nativeAsset: { ...ethereum.nativeAsset, erc20Address } };
    useBackendNetworksStore.setState({ backendNetworks: [arcNetwork, SOLANA_NETWORK] });
    const state = useBackendNetworksStore.getState();
    expect(state.getChainsNativeAsset()[arc.id].erc20Address).toBe(erc20Address ?? '0x3600000000000000000000000000000000000000');
    expect(state.getNativeAsset(arc.id)).toBe(state.getChainsNativeAsset()[arc.id]);
    expect(state.getChainsNativeAsset()[SOLANA_CHAIN_ID]).toBe(SOLANA_NETWORK.nativeAsset);
    expect(arcNetwork.nativeAsset.erc20Address).toBe(erc20Address);
  }
);

it('replaces populated metadata with a successful empty response', async () => {
  mocks.fetch.mockResolvedValue({ networks: [] });
  await useBackendNetworksStore.getState().fetch(undefined, { staleTime: 0 });
  expect(useBackendNetworksStore.getState().backendNetworks).toEqual([]);
  expect(useBackendNetworksStore.getState().getSupportedChainIds()).toEqual([]);
});
