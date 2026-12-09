import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ChainId } from '@/features/network/types/backendNetworks';
import { logger } from '@/logger';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { queryClient } from '@/react-query';

import { openIssuerToken } from './openIssuerToken';

vi.mock('@/navigation/Navigation', () => ({
  default: { getActiveRouteName: vi.fn(), goBack: vi.fn(), replaceBeneath: vi.fn() },
}));
vi.mock('@/react-query', () => ({ queryClient: { fetchQuery: vi.fn() } }));
vi.mock('@/resources/assets/externalAssetsQuery', () => ({
  EXTERNAL_TOKEN_STALE_TIME: 0,
  externalTokenQueryFunction: vi.fn(),
  externalTokenQueryKey: vi.fn(),
}));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({
  userAssetsStoreManager: { getState: () => ({ currency: 'USD' }) },
}));
vi.mock('@/logger', () => ({ logger: { error: vi.fn() }, RainbowError: Error }));

const viewedToken = { address: '0xd0601ce157db5bdc3162bbac2a2c8af5320d9eec', chainId: 4663 as ChainId };
const issuerToken = { address: '0x1111111111111111111111111111111111111111', chainId: ChainId.base };
const asset = { address: issuerToken.address, chainId: issuerToken.chainId, decimals: 18 };

describe('openIssuerToken', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Navigation.getActiveRouteName).mockReturnValue(Routes.UNDERLYING_ASSET_SHEET);
  });

  it('closes the panel without fetching when the tapped token is the one being viewed', async () => {
    await openIssuerToken({ ...viewedToken, address: viewedToken.address.toUpperCase() }, viewedToken);

    expect(Navigation.goBack).toHaveBeenCalledOnce();
    expect(queryClient.fetchQuery).not.toHaveBeenCalled();
  });

  it('swaps the token sheet beneath the panel for the fetched token', async () => {
    vi.mocked(queryClient.fetchQuery).mockResolvedValue(asset);

    await openIssuerToken(issuerToken, viewedToken);

    expect(Navigation.replaceBeneath).toHaveBeenCalledWith(Routes.EXPANDED_ASSET_SHEET_V2, { ...issuerToken, asset });
  });

  it('does not navigate when the user left the panel during the fetch', async () => {
    vi.mocked(queryClient.fetchQuery).mockImplementation(async () => {
      vi.mocked(Navigation.getActiveRouteName).mockReturnValue(Routes.WALLET_SCREEN);
      return asset;
    });

    await openIssuerToken(issuerToken, viewedToken);

    expect(Navigation.replaceBeneath).not.toHaveBeenCalled();
  });

  it('logs and stays put when the fetch fails or finds no token', async () => {
    vi.mocked(queryClient.fetchQuery).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(null);

    await openIssuerToken(issuerToken, viewedToken);
    await openIssuerToken(issuerToken, viewedToken);

    expect(logger.error).toHaveBeenCalledOnce();
    expect(Navigation.replaceBeneath).not.toHaveBeenCalled();
  });
});
