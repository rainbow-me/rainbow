import { type ChainId } from '@/features/network/types/backendNetworks';
import { logger, RainbowError } from '@/logger';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { queryClient } from '@/react-query';
import { EXTERNAL_TOKEN_STALE_TIME, externalTokenQueryFunction, externalTokenQueryKey } from '@/resources/assets/externalAssetsQuery';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';

type TokenKey = { address: string; chainId: ChainId };

/**
 * Opens `token`'s sheet in place of the Underlying Asset sheet, so back returns to the sheet it was opened from.
 * The token is fetched first because the sheet hands its route asset (decimals included) to swaps.
 */
export async function openIssuerToken(token: TokenKey, viewedToken: TokenKey): Promise<void> {
  if (token.chainId === viewedToken.chainId && token.address.toLowerCase() === viewedToken.address.toLowerCase()) {
    Navigation.goBack();
    return;
  }

  const currency = userAssetsStoreManager.getState().currency;
  try {
    const asset = await queryClient.fetchQuery(externalTokenQueryKey({ ...token, currency }), externalTokenQueryFunction, {
      staleTime: EXTERNAL_TOKEN_STALE_TIME,
    });
    if (!asset || Navigation.getActiveRouteName() !== Routes.UNDERLYING_ASSET_SHEET) return;
    Navigation.replace(Routes.EXPANDED_ASSET_SHEET_V2, { address: token.address, chainId: token.chainId, asset });
  } catch (error) {
    logger.error(new RainbowError('[openIssuerToken] Failed to fetch the issuer token', error), token);
  }
}
