import { POLYMARKET_DATA_API_URL } from '@/features/polymarket/constants';
import { rainbowFetch } from '@/framework/data/http/rainbowFetch';

import { type PolymarketInterval, type PricePoint } from '../types';

/**
 * Fetches prices for one outcome token in chronological order. The last point
 * can fall between bucket boundaries, so use the timestamps returned by the API.
 */
export async function fetchPriceHistory(
  tokenId: string,
  interval: PolymarketInterval,
  bucketSeconds: number,
  abortController: AbortController | null
): Promise<PricePoint[]> {
  const { data: page } = await rainbowFetch<{ data: PricePoint[] }>(`${POLYMARKET_DATA_API_URL}/prices-history`, {
    abortController,
    params: { token_id: tokenId, interval, bucket_seconds: String(bucketSeconds) },
  });
  return page.data;
}
