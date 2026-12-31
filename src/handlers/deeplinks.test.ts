import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import Routes from '@/navigation/routesNames';

import handleDeeplink from './deeplinks';

const mocks = vi.hoisted(() => ({ fetchExternalToken: vi.fn(), navigate: vi.fn() }));
vi.mock('@/resources/assets/externalAssetsQuery', () => ({ fetchExternalToken: mocks.fetchExternalToken }));
vi.mock('@/navigation/Navigation', () => ({ default: { handleAction: mocks.navigate } }));
vi.mock('@/redux/store', () => ({ default: { getState: () => ({ settings: { nativeCurrency: 'USD' } }) } }));
vi.mock('@/state/wallets/walletsStore', () => ({ getWalletReady: () => true }));
vi.mock('@/features/network/utils/evmNetwork', () => ({
  getEvmChainIdByName: (name: string) => (name === 'base' ? 8453 : undefined),
}));
vi.mock('@/logger', () => ({ logger: { debug: vi.fn(), warn: vi.fn() } }));
vi.mock('@walletconnect/utils', () => ({}));
vi.mock('@/__swaps__/screens/Swap/navigateToSwaps', () => ({}));
vi.mock('@/__swaps__/screens/Swap/resources/search/searchV2', () => ({}));
vi.mock('@/__swaps__/utils/assets', () => ({}));
vi.mock('@/__swaps__/utils/swaps', () => ({}));
vi.mock('@/analytics', () => ({}));
vi.mock('@/components/toasts/WalletConnectToast', () => ({}));
vi.mock('@/features/address/data/resolveAddress', () => ({}));
vi.mock('@/features/ens/data/useEnsNameStore', () => ({}));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({}));
vi.mock('@/features/transfer/utils/startSendFromEthereumUrl', () => ({}));
vi.mock('@/features/wallet-connect/services/pair', () => ({}));
vi.mock('@/state/assets/userAssets', () => ({}));
vi.mock('@/utils/ethereumUtils', () => ({}));

const ADDRESS = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
function openTokenLink(url: string) {
  return handleDeeplink({ url, initialRoute: null, handleRequestUrl: vi.fn(), sendFailureToClient: vi.fn() });
}

beforeEach(() => {
  vi.useFakeTimers();
  mocks.fetchExternalToken.mockReset();
  mocks.navigate.mockClear();
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

it.each(['https://rainbow.me/token/base', 'https://rainbow.me/token/base/', `https://rainbow.me/token/unknown/${ADDRESS}`])(
  'ignores incomplete or unsupported token links without rejecting: %s',
  async url => {
    await expect(openTokenLink(url)).resolves.toBeUndefined();
    await vi.runAllTimersAsync();
    expect(mocks.fetchExternalToken).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  }
);

it('still fetches and opens a valid token with its normalized chain-specific ID', async () => {
  const address = ADDRESS.toLowerCase();
  const asset = { address, symbol: 'USDC' };
  mocks.fetchExternalToken.mockResolvedValue(asset);

  await openTokenLink(`https://rainbow.me/token/base/${ADDRESS}`);
  expect(mocks.fetchExternalToken).toHaveBeenCalledExactlyOnceWith({ address, chainId: 8453, currency: 'USD' });
  expect(mocks.navigate).toHaveBeenCalledExactlyOnceWith(Routes.WALLET_SCREEN);

  await vi.runAllTimersAsync();
  expect(mocks.navigate).toHaveBeenLastCalledWith(Routes.EXPANDED_ASSET_SHEET_V2, {
    asset: { ...asset, uniqueId: `${address}_8453`, chainId: 8453 },
    address,
    chainId: 8453,
  });
});
