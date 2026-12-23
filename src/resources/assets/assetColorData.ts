import { normalizeAssetId } from '@/entities/assetId';

import { getAssetHolding } from './assetHolding';
import { getExternalAssetFromCache } from './externalAssetsQuery';

/** Read existing color data on render without subscribing or fetching. */
export function getAssetColorData(uniqueId: string | undefined) {
  const holding = getAssetHolding(uniqueId);
  if (!holding) return getExternalAssetFromCache(normalizeAssetId(uniqueId ?? ''));
  return {
    address: holding.address,
    colors: holding.colors,
    icon_url: holding.icon_url,
  };
}
