import { beforeEach, expect, it, vi } from 'vitest';

import useAccountAsset from './useAccountAsset';

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), parse: vi.fn(asset => asset) }));
vi.mock('@/state/assets/userAssets', () => ({
  useUserAssetsStore: (select: (state: unknown) => unknown) => select({ getLegacyUserAsset: mocks.lookup }),
}));
vi.mock('@/screens/token-launcher/state/rainbowSuperTokenStore', () => ({
  useSuperTokenStore: (select: (state: unknown) => unknown) => select({ getSuperToken: () => undefined }),
}));
vi.mock('@/parsers/accounts', () => ({ parseAssetNative: mocks.parse }));
vi.mock('./useAccountSettings', () => ({ default: () => ({ nativeCurrency: 'USD' }) }));

beforeEach(() => vi.clearAllMocks());
it('disables EVM lookup for a shared row showing a Solana asset', () => {
  expect(useAccountAsset(undefined, 'USD')).toBeUndefined();
  expect(mocks.lookup).not.toHaveBeenCalled();
  expect(mocks.parse).not.toHaveBeenCalled();
});
it('keeps EVM lookup and currency formatting when a row changes back to an EVM asset', () => {
  useAccountAsset(undefined, 'USD');
  const asset = { address: 'eth', chainId: 1 };
  mocks.lookup.mockReturnValue(asset);
  expect(useAccountAsset('eth_1', 'USD')).toBe(asset);
  expect(mocks.lookup).toHaveBeenCalledWith('eth_1');
  expect(mocks.parse).toHaveBeenCalledWith(asset, 'USD');
});
