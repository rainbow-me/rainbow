import { createBaseStore, type Store } from '@storesjs/stores';
import type { Address } from 'viem';

import { getUniqueId } from '@/entities/assetId';
import type { NativeCurrencyKey } from '@/features/currency/types';
import type { BackendNetwork, ChainId } from '@/features/network/types/backendNetworks';
import type { Asset, DiscoveredAssets, Effect } from '@/features/simulation/types';
import { mapWithConcurrency } from '@/framework/core/utils/mapWithConcurrency';
import { getPlatformClient } from '@/resources/platform/client';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import type { TokenData } from '@/state/liveTokens/types';
import { getCachedNftCollection } from '@/state/nfts/nftsStoreManager';
import { getAccountAddress } from '@/state/wallets/walletsStore';
import isLowerCaseMatch from '@/utils/isLowerCaseMatch';

/** Optional presentation data shared by rows for one asset in this signing request. */
export type AssetDetails = { name?: string; icon?: string; price?: string };
type AssetStore = Store<AssetDetails>;
type CollectionMetadata = { name?: string; imageUrl?: string };
type NftId = DiscoveredAssets['nfts'][number];
type NftItem = {
  name?: string;
  media?: { thumbnail?: { url?: string }; image?: { url?: string } };
};

/**
 * The effect stays fixed; only rows for the enriched asset subscribe to its presentation data.
 */
export type SimulationRow = { effect: Effect; useDetails: () => AssetDetails };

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

const EMPTY_DETAILS: AssetDetails = {};
const NFT_LOOKUP_CONCURRENCY = 4;

/**
 * Presentation data for one signing request. Effects of the same asset share a
 * memory-only store, whether enrichment completes before or after the first render.
 */
export class SimulationAssets {
  private readonly assets = new Map<string, AssetStore>();

  /**
   * Binds measured effects to their assets, including NFT lookups still queued.
   */
  rowsFor(effects: Effect[]): SimulationRow[] {
    return effects.map(effect => ({ effect, useDetails: this.detailsFor(assetKey(effect.asset)) }));
  }

  /**
   * Starts metadata, prices and image decoding at discovery. Each field becomes
   * available independently; the promise settles once all work is finished.
   */
  async prepare({ assets, chainId, account, native, currency, prepareIcon, signal }: PrepareAssetsParams): Promise<void> {
    const missingIcons = new Map<string, AssetStore>();
    const quotes = new Map<string, AssetStore>();
    const images = new Map<string, Promise<boolean>>();
    const artwork: Promise<void>[] = [];

    function loadIcon(entry: AssetStore, url?: string): void {
      if (!url || signal.aborted) return;

      let decoded = images.get(url);
      if (!decoded) {
        decoded = prepareIcon(url, signal);
        images.set(url, decoded);
      }
      artwork.push(
        decoded.then(loaded => {
          if (loaded && !signal.aborted) entry.setState({ icon: url });
        })
      );
    }

    const jobs: Promise<unknown>[] = [];
    if (assets.nativeBalanceChanged) {
      const entry = this.detailsFor('native');
      quotes.set(`${native.address}:${chainId}`, entry);
      loadIcon(entry, native.iconURL);
    }

    if (assets.tokens.length) {
      const isSelectedWallet = isLowerCaseMatch(account, getAccountAddress());
      const holdings = isSelectedWallet ? useUserAssetsStore.getState() : undefined;

      for (const token of assets.tokens) {
        const address = token.address.toLowerCase();
        const id = `${address}:${chainId}`;
        const entry = this.detailsFor(address);

        const icon = holdings?.getUserAsset(getUniqueId(address, chainId))?.icon_url;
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

          const entry = this.detailsFor(nftKey(nft));
          if (item.name) entry.setState({ name: item.name });
          loadIcon(entry, item.media?.thumbnail?.url || item.media?.image?.url);
        })
      );
    }

    if (assets.collections.length) {
      jobs.push(
        mapWithConcurrency(assets.collections, NFT_LOOKUP_CONCURRENCY, async address => {
          if (signal.aborted) return;
          const collection = getCachedNftCollection(account, chainId, address);
          const entry = this.detailsFor(collectionKey(address));
          if (collection?.name) entry.setState({ name: collection.name });
          loadIcon(entry, collection?.imageUrl ?? undefined);
          if (collection?.name && collection.imageUrl) return;

          const remote = await fetchCollection(chainId, address, account, signal);
          if (!remote || signal.aborted) return;
          if (!collection?.name && remote.name) entry.setState({ name: remote.name });
          if (!collection?.imageUrl) loadIcon(entry, remote.imageUrl);
        })
      );
    }

    await Promise.allSettled(jobs);
    await Promise.allSettled(artwork);
  }

  private detailsFor(key: string): AssetStore {
    const existing = this.assets.get(key);
    if (existing) return existing;

    const store = createBaseStore<AssetDetails>(() => EMPTY_DETAILS);
    this.assets.set(key, store);
    return store;
  }
}

async function fetchTokenIcons(
  missing: Map<string, AssetStore>,
  loadIcon: (entry: AssetStore, url?: string) => void,
  signal: AbortSignal
): Promise<void> {
  const { data } = await getPlatformClient().get<{ result?: Record<string, { iconUrl?: string }> }>('/tokens/GetTokens', {
    params: { tokenIds: Array.from(missing.keys()).join(',') },
    signal,
  });

  for (const [id, entry] of missing) loadIcon(entry, data.result?.[id]?.iconUrl);
}

async function fetchQuotes(entries: Map<string, AssetStore>, currency: NativeCurrencyKey, signal: AbortSignal): Promise<void> {
  const { data } = await getPlatformClient().get<{ result?: Record<string, Pick<TokenData, 'price' | 'reliability'>> }>(
    '/prices/GetCurrentPrices',
    {
      params: { tokenIds: Array.from(entries.keys()).join(','), currency },
      signal,
    }
  );

  if (signal.aborted) return;
  for (const [id, entry] of entries) {
    const quote = data.result?.[id];
    if (!quote || quote.reliability?.status === 'PRICE_RELIABILITY_STATUS_NOT_TRUSTED') continue;

    const price = Number(quote.price);
    if (Number.isFinite(price) && price > 0) entry.setState({ price: quote.price });
  }
}

async function fetchNft(chainId: ChainId, nft: NftId, signal: AbortSignal): Promise<NftItem | undefined> {
  const { data } = await getPlatformClient().get<{ result?: { nft?: NftItem } }>('/nfts/GetNFT', {
    params: { chainId: String(chainId), contractAddress: nft.address, tokenId: nft.tokenId },
    signal,
  });
  return data.result?.nft;
}

async function fetchCollection(
  chainId: ChainId,
  contract: Address,
  account: Address,
  signal: AbortSignal
): Promise<CollectionMetadata | undefined> {
  const { data } = await getPlatformClient().get<{ result?: { collection?: CollectionMetadata } }>('/nfts/ListWalletCollectionNFTs', {
    params: { chainId: String(chainId), contractAddress: contract, address: account, limit: '1' },
    signal,
  });
  return data.result?.collection;
}

function assetKey(asset: Asset): string {
  switch (asset.kind) {
    case 'native':
      return 'native';
    case 'nft':
      return nftKey(asset);
    case 'collection':
      return collectionKey(asset.address);
    case 'token':
      return asset.address.toLowerCase();
  }
}

function collectionKey(address: Address): string {
  return `collection:${address.toLowerCase()}`;
}

function nftKey(nft: NftId): string {
  return `${nft.address.toLowerCase()}:${nft.tokenId}`;
}
