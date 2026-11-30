import { getAddress, type Address } from 'viem';

import { getUniqueId } from '@/entities/assetId';
import type { NativeCurrencyKey } from '@/features/currency/types';
import type { BackendNetwork, ChainId } from '@/features/network/types/backendNetworks';
import type { DiscoveredAssets, Effect } from '@/features/simulation/types';
import { mapWithConcurrency } from '@/framework/core/utils/mapWithConcurrency';
import { getPlatformClient } from '@/resources/platform/client';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import type { TokenData } from '@/state/liveTokens/types';

type AssetDetails = { name?: string; icon?: string; price?: string };
type NftId = DiscoveredAssets['nfts'][number];
type NftItem = {
  name?: string;
  media?: { thumbnail?: { url?: string }; image?: { url?: string } };
};

/**
 * An exact wallet effect plus only the presentation data ready at reveal.
 */
export type SimulationRow = { effect: Effect } & AssetDetails;

/**
 * Resolves true when the display-sized image is decoded, or false on failure or cancellation.
 */
export type PrepareIcon = (url: string, signal: AbortSignal) => Promise<boolean>;

type PrepareAssetsParams = {
  assets: DiscoveredAssets;
  chainId: ChainId;
  account: Address;
  native: BackendNetwork['nativeAsset'];
  currency: NativeCurrencyKey;
  prepareIcon: PrepareIcon;
  signal: AbortSignal;
};

type PreparedAssets = {
  details: ReadonlyMap<string, AssetDetails>;
  ready: Promise<unknown>;
};

const MAX_REVEAL_WAIT_MS = 200;
const NFT_LOOKUP_CONCURRENCY = 4;

/**
 * Starts independent batches for ERC-20 icons and fungible spot prices, plus NFT
 * item lookups. Known artwork starts decoding without waiting for any network batch.
 */
export function prepareSimulationAssets({
  assets,
  chainId,
  account,
  native,
  currency,
  prepareIcon,
  signal,
}: PrepareAssetsParams): PreparedAssets {
  const details = new Map<string, AssetDetails>();
  const missingIcons = new Map<string, AssetDetails>();
  const quotes = new Map<string, AssetDetails>();
  const images = new Map<string, Promise<boolean>>();
  const artwork: Promise<void>[] = [];

  function loadIcon(entry: AssetDetails, url?: string): void {
    if (!url || signal.aborted) return;

    let decoded = images.get(url);
    if (!decoded) {
      decoded = prepareIcon(url, signal);
      images.set(url, decoded);
    }
    artwork.push(
      decoded.then(loaded => {
        if (loaded) entry.icon = url;
      })
    );
  }

  const jobs: Promise<unknown>[] = [];
  if (assets.nativeBalanceChanged) {
    const entry: AssetDetails = {};
    details.set('native', entry);
    quotes.set(`${native.address}:${chainId}`, entry);
    loadIcon(entry, native.iconURL);
  }

  if (assets.tokens.length) {
    const holdings = useUserAssetsStore.getState(getAddress(account));
    for (const token of assets.tokens) {
      const address = token.address.toLowerCase();
      const id = `${address}:${chainId}`;
      const entry: AssetDetails = {};
      details.set(address, entry);

      const icon = holdings.getUserAsset(getUniqueId(address, chainId))?.icon_url;
      if (icon) loadIcon(entry, icon);
      else missingIcons.set(id, entry);
      if (token.balanceMayChange) quotes.set(id, entry);
    }
  }

  if (missingIcons.size) jobs.push(fetchTokenIcons(missingIcons, loadIcon, signal));
  if (quotes.size) jobs.push(fetchQuotes(quotes, currency, signal));
  if (assets.nfts.length) {
    jobs.push(
      mapWithConcurrency(assets.nfts, NFT_LOOKUP_CONCURRENCY, async nft => {
        if (signal.aborted) return;
        const item = await fetchNft(chainId, nft, signal);
        if (!item || signal.aborted) return;

        const entry = { name: item.name };
        details.set(nftKey(nft), entry);
        loadIcon(entry, item.media?.thumbnail?.url || item.media?.image?.url);
      })
    );
  }

  const ready = Promise.allSettled(jobs).then(() => Promise.allSettled(artwork));
  return { details, ready };
}

/**
 * After simulation, wait at most 200 ms and publish one snapshot. Later asset
 * lookups cannot change amounts, names or images on the open sheet.
 */
export async function revealSimulationRows(effects: Effect[], prepared?: PreparedAssets): Promise<SimulationRow[]> {
  if (!effects.length || !prepared) return effects.map(effect => ({ effect }));

  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>(resolve => {
    timer = setTimeout(resolve, MAX_REVEAL_WAIT_MS);
  });

  try {
    await Promise.race([prepared.ready, deadline]);
  } finally {
    clearTimeout(timer);
  }

  return effects.map(effect => {
    const asset = effect.asset;
    const key = asset.kind === 'nft' ? nftKey(asset) : asset.kind === 'native' ? 'native' : asset.address.toLowerCase();
    return { effect, ...prepared.details.get(key) };
  });
}

async function fetchTokenIcons(
  missing: Map<string, AssetDetails>,
  loadIcon: (entry: AssetDetails, url?: string) => void,
  signal: AbortSignal
): Promise<void> {
  const { data } = await getPlatformClient().get<{ result?: Record<string, { iconUrl?: string }> }>('/tokens/GetTokens', {
    params: { tokenIds: Array.from(missing.keys()).join(',') },
    signal,
  });

  for (const [id, entry] of missing) loadIcon(entry, data.result?.[id]?.iconUrl);
}

async function fetchQuotes(entries: Map<string, AssetDetails>, currency: NativeCurrencyKey, signal: AbortSignal): Promise<void> {
  const { data } = await getPlatformClient().get<{ result?: Record<string, Pick<TokenData, 'price' | 'reliability'>> }>(
    '/prices/GetCurrentPrices',
    {
      params: { tokenIds: Array.from(entries.keys()).join(','), currency },
      signal,
    }
  );

  for (const [id, entry] of entries) {
    const quote = data.result?.[id];
    if (!quote || quote.reliability?.status === 'PRICE_RELIABILITY_STATUS_NOT_TRUSTED') continue;

    const price = Number(quote.price);
    if (Number.isFinite(price) && price > 0) entry.price = quote.price;
  }
}

async function fetchNft(chainId: ChainId, nft: NftId, signal: AbortSignal): Promise<NftItem | undefined> {
  const { data } = await getPlatformClient().get<{ result?: { nft?: NftItem } }>('/nfts/GetNFT', {
    params: { chainId: String(chainId), contractAddress: nft.address, tokenId: nft.tokenId },
    signal,
  });
  return data.result?.nft;
}

function nftKey(nft: NftId): string {
  return `${nft.address.toLowerCase()}:${nft.tokenId}`;
}
