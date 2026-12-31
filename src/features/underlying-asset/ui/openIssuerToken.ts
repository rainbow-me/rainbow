import { type UnderlyingStock } from '@/entities/tokens';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { navigateToPerpDetailScreen } from '@/features/perps/navigation/marketNavigation';
import { hyperliquidMarketsActions } from '@/features/perps/stores/hyperliquidMarketsStore';
import { HAS_SEEN_PERPS_EXPLAIN_KEY } from '@/features/perps/utils/navigateToPerps';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { device } from '@/storage';

import { type IssuerListing } from '../data/underlyingAssetStore';

/** The screen beneath the Underlying Asset sheet */
export type ViewedListing = { type: 'token'; address: string; chainId: ChainId } | { type: 'perp'; symbol: string };

/**
 * Closes the Underlying Asset sheet and shows `token` in a token sheet beneath it, which loads the rest of its data.
 */
export function openIssuerToken(
  token: IssuerListing['token'],
  viewed: ViewedListing,
  underlying: UnderlyingStock & { accentColor: string },
  perpSymbol: string | null
): void {
  if (viewed.type === 'token' && token.chainId === viewed.chainId && token.address.toLowerCase() === viewed.address.toLowerCase()) {
    Navigation.goBack();
    return;
  }
  const params = {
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
    stockPerpSymbol: perpSymbol ?? undefined,
  };
  if (viewed.type === 'token') {
    Navigation.goBackWithParams(Routes.EXPANDED_ASSET_SHEET_V2, params);
  } else {
    Navigation.goBackReplacing(Routes.EXPANDED_ASSET_SHEET_V2, params);
  }
}

/** Closes the Underlying Asset sheet and shows the perp market `symbol` beneath it, as `openIssuerToken` does a token */
export function openUnderlyingPerp(symbol: string, viewed: ViewedListing): void {
  if (viewed.type === 'perp' && viewed.symbol === symbol) {
    Navigation.goBack();
    return;
  }
  const market = hyperliquidMarketsActions.getMarket(symbol);
  if (!market) return;
  // The perps explainer has to show first and opens on top, so the perp opens over the screen beneath instead
  if (!device.get([HAS_SEEN_PERPS_EXPLAIN_KEY])) {
    Navigation.goBack();
    navigateToPerpDetailScreen(symbol);
    return;
  }
  Navigation.goBackReplacing(Routes.PERPS_DETAIL_SCREEN, { market });
}
