import { isAddress, type Address } from 'viem';

import { type ChainId } from '@/features/network/types/backendNetworks';

/** What the platform gateway links a Hyperliquid market to. Named apart from `PerpMarket`, the market itself */
export type PerpMarketLinks = {
  market: string;
  underlyingAsset?: { name: string; ticker: string; iconUrl: string };
  spotToken?: { address: Address; chainId: ChainId };
};

type GatewayPerpMarket = {
  market?: unknown;
  deployer?: { dex?: unknown; name?: unknown; iconUrl?: unknown } | null;
  underlyingAsset?: { name?: unknown; ticker?: unknown; iconUrl?: unknown } | null;
  spotToken?: { address?: unknown; chainId?: unknown } | null;
};

/**
 * `GET /tokens/GetPerpMarkets` body. A batch with a failed market reports `success: false` and still returns the others in
 * `result`; failed markets are listed in `errors` (messages) and unknown ones in a not-found list, so both just have no entry.
 * `underlyingAsset` and `spotToken` are omitted when the market has none.
 */
export type GetPerpMarketsResponse = {
  result?: Record<string, GatewayPerpMarket | null> | null;
};

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function parseUnderlyingAsset(asset: GatewayPerpMarket['underlyingAsset']): PerpMarketLinks['underlyingAsset'] {
  const name = nonEmptyString(asset?.name);
  if (!name) return undefined;
  return { name, ticker: nonEmptyString(asset?.ticker) ?? '', iconUrl: nonEmptyString(asset?.iconUrl) ?? '' };
}

function parseSpotToken(token: GatewayPerpMarket['spotToken']): PerpMarketLinks['spotToken'] {
  const address = token?.address;
  const chainId = token?.chainId;
  if (typeof address !== 'string' || !isAddress(address)) return undefined;
  if (typeof chainId !== 'number' || !Number.isInteger(chainId) || chainId <= 0) return undefined;
  return { address, chainId };
}

export function parsePerpMarketLinks(response: GetPerpMarketsResponse): Record<string, PerpMarketLinks> {
  const links: Record<string, PerpMarketLinks> = {};
  for (const [market, entry] of Object.entries(response.result ?? {})) {
    if (!entry) continue;
    const underlyingAsset = parseUnderlyingAsset(entry.underlyingAsset);
    const spotToken = parseSpotToken(entry.spotToken);
    links[market] = { market, ...(underlyingAsset && { underlyingAsset }), ...(spotToken && { spotToken }) };
  }
  return links;
}
