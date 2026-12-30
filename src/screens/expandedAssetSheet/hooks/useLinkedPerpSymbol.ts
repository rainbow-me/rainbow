import { useRemoteConfig } from '@/features/config/stores/remoteConfig';
import { useExpandedAssetSheetContext } from '@/screens/expandedAssetSheet/context/ExpandedAssetSheetContext';

/**
 * The perp market symbol the token metadata links the token to, when perps are enabled.
 * `pendingSymbol` stands in until the metadata arrives, or if it has no asset data.
 * Whether the app lists that market is up to the caller: subscribing to the markets store fetches every market.
 */
export function useLinkedPerpSymbol(pendingSymbol?: string): string | undefined {
  const { assetMetadata } = useExpandedAssetSheetContext();
  const perpsEnabled = useRemoteConfig('perps_enabled').perps_enabled;
  const asset = assetMetadata?.asset;
  const symbol = asset ? asset.perpMarket?.market : pendingSymbol;
  return perpsEnabled && symbol ? symbol : undefined;
}
