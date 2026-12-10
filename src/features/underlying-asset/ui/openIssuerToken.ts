import { type UnderlyingStock } from '@/entities/tokens';
import { type ChainId } from '@/features/network/types/backendNetworks';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';

import { type IssuerListing } from '../data/underlyingAssetStore';

/**
 * Closes the Underlying Asset sheet and shows `token` in the token sheet beneath it, which loads the rest of its data.
 */
export function openIssuerToken(
  token: IssuerListing['token'],
  viewedToken: { address: string; chainId: ChainId },
  underlying: UnderlyingStock & { accentColor: string }
): void {
  if (token.chainId === viewedToken.chainId && token.address.toLowerCase() === viewedToken.address.toLowerCase()) {
    Navigation.goBack();
    return;
  }
  Navigation.goBackWithParams(Routes.EXPANDED_ASSET_SHEET_V2, {
    address: token.address,
    chainId: token.chainId,
    asset: {
      address: token.address,
      chainId: token.chainId,
      color: underlying.accentColor,
      decimals: token.decimals,
      name: token.name,
      symbol: token.symbol,
      underlyingStock: { name: underlying.name, iconUrl: underlying.iconUrl },
    },
    // Params merge, so the previous token's flags must be cleared
    hideClaimSection: undefined,
  });
}
