import { createBaseStore, type Store } from '@storesjs/stores';
import type { Address } from 'viem';

import { getUniqueId } from '@/entities/assetId';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { backendNetworksActions } from '@/features/network/stores/backendNetworksStore';
import type { BackendNetwork, ChainId } from '@/features/network/types/backendNetworks';
import type { Asset, DiscoveredAssets, Effect } from '@/features/simulation/types';
import { mapWithConcurrency } from '@/framework/core/utils/mapWithConcurrency';
import { getPlatformClient } from '@/resources/platform/client';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import type { TokenData } from '@/state/liveTokens/types';
import { useNftsStore } from '@/state/nfts/nfts';
import { getAccountAddress } from '@/state/wallets/walletsStore';
import isLowerCaseMatch from '@/utils/isLowerCaseMatch';

/** Optional metadata shared by the rows for one asset. */
export type AssetDetails = { name?: string; icon?: string; price?: string };
type AssetStore = Store<AssetDetails>;
type NftId = DiscoveredAssets['nfts'][number];

type CollectionMetadata = { name?: string; imageUrl?: string };
type NftItem = {
  name?: string;
  media?: { thumbnail?: { url?: string }; image?: { url?: string } };
};

/** A measured effect and its request-local metadata subscription. */
export type SimulationRow = { effect: Effect; useDetails: () => AssetDetails };

/**
 * Resolves when the row-sized image is decoded. Failure or cancellation
 * resolves to false so a missing image never prevents reveal.
 */
export type PrepareIcon = (url: string, signal: AbortSignal) => Promise<boolean>;

type AssetRequest = {
  chainId: ChainId;
  account: Address;
  native: BackendNetwork['nativeAsset'];
  currency: NativeCurrencyKey;
  prepareIcon: PrepareIcon;
  signal: AbortSignal;
};

const EMPTY_DETAILS: AssetDetails = {};
const NFT_LOOKUP_CONCURRENCY = 4;
const TOKEN_ID_PATTERN = /#\d+/g;

/**
 * Owns metadata and image loads for one preview. Rows for the same asset
 * share a store and can receive metadata after the card is visible.
 */
export class SimulationAssets {
  private readonly assets = new Map<string, AssetStore>();
  private readonly images = new Map<string, Promise<boolean>>();
  private readonly artwork: Promise<void>[] = [];

  constructor(private readonly request: AssetRequest) {}

  rowsFor(effects: Effect[]): SimulationRow[] {
    return effects.map(effect => ({ effect, useDetails: this.detailsFor(assetKey(effect.asset)) }));
  }

  /**
   * Starts independent lookups at discovery. NFT lookups have a concurrency
   * limit, but decoding an image does not hold a lookup slot.
   */
  async prepare(assets: DiscoveredAssets): Promise<void> {
    const lookups: Promise<unknown>[] = [];
    if (assets.nativeBalanceChanged || assets.tokens.length) lookups.push(this.prepareTokens(assets));
    if (assets.nfts.length) lookups.push(mapWithConcurrency(assets.nfts, NFT_LOOKUP_CONCURRENCY, nft => this.prepareNft(nft)));
    if (assets.collections.length) {
      lookups.push(mapWithConcurrency(assets.collections, NFT_LOOKUP_CONCURRENCY, contract => this.prepareCollection(contract)));
    }

    await Promise.allSettled(lookups);
    await Promise.allSettled(this.artwork);
  }

  private async prepareTokens({ nativeBalanceChanged, tokens }: DiscoveredAssets): Promise<void> {
    const { account, chainId, native } = this.request;
    const missingIcons = new Map<string, AssetStore>();
    const quotes = new Map<string, AssetStore>();

    if (nativeBalanceChanged) {
      const entry = this.detailsFor('native');
      quotes.set(`${native.address}:${chainId}`, entry);
      this.loadIcon(entry, native.iconURL);
    }

    if (tokens.length) {
      const holdings = isLowerCaseMatch(account, getAccountAddress()) ? useUserAssetsStore.getState() : undefined;
      for (const token of tokens) {
        const address = token.address.toLowerCase();
        const id = `${address}:${chainId}`;
        const entry = this.detailsFor(address);
        const icon = holdings?.getUserAsset(getUniqueId(address, chainId))?.icon_url;

        if (icon) this.loadIcon(entry, icon);
        else missingIcons.set(id, entry);
        if (token.balanceMayChange) quotes.set(id, entry);
      }
    }

    await Promise.allSettled([this.fetchTokenIcons(missingIcons), this.fetchQuotes(quotes)]);
  }

  private async fetchTokenIcons(entries: Map<string, AssetStore>): Promise<void> {
    if (!entries.size) return;
    const { data } = await getPlatformClient().get<{ result?: Record<string, { iconUrl?: string }> }>('/tokens/GetTokens', {
      params: { tokenIds: Array.from(entries.keys()).join(',') },
      signal: this.request.signal,
    });

    for (const [id, entry] of entries) this.loadIcon(entry, data.result?.[id]?.iconUrl);
  }

  private async fetchQuotes(entries: Map<string, AssetStore>): Promise<void> {
    if (!entries.size) return;
    const { currency, signal } = this.request;
    const { data } = await getPlatformClient().get<{ result?: Record<string, Pick<TokenData, 'price' | 'reliability'>> }>(
      '/prices/GetCurrentPrices',
      { params: { tokenIds: Array.from(entries.keys()).join(','), currency }, signal }
    );

    if (signal.aborted) return;
    for (const [id, entry] of entries) {
      const quote = data.result?.[id];
      if (!quote || quote.reliability?.status === 'PRICE_RELIABILITY_STATUS_NOT_TRUSTED') continue;

      const price = Number(quote.price);
      if (Number.isFinite(price) && price > 0) entry.setState({ price: quote.price });
    }
  }

  private async prepareNft(nft: NftId): Promise<void> {
    const { chainId, signal } = this.request;
    if (signal.aborted) return;

    const { data } = await getPlatformClient().get<{ result?: { nft?: NftItem } }>('/nfts/GetNFT', {
      params: { chainId: String(chainId), contractAddress: nft.address, tokenId: nft.tokenId },
      signal,
    });
    const item = data.result?.nft;
    if (!item || signal.aborted) return;

    const entry = this.detailsFor(nftKey(nft));
    const name = item.name?.trim();

    if (name) {
      const idLabel = `#${nft.tokenId}`;
      const hasId = name.match(TOKEN_ID_PATTERN)?.includes(idLabel);
      entry.setState({ name: hasId ? name : `${name} ${idLabel}` });
    }

    this.loadIcon(entry, item.media?.thumbnail?.url || item.media?.image?.url);
  }

  private async prepareCollection(contract: Address): Promise<void> {
    const { account, chainId, signal } = this.request;
    if (signal.aborted) return;

    const entry = this.detailsFor(collectionKey(contract));
    const collections = isLowerCaseMatch(account, getAccountAddress()) ? useNftsStore.getState().collections : undefined;
    const network = backendNetworksActions.getChainsName()[chainId];
    const cached = collections?.get(`${network}_${contract}`.toLowerCase());

    if (cached?.name) entry.setState({ name: cached.name });
    this.loadIcon(entry, cached?.imageUrl);
    if (cached?.name && cached.imageUrl) return;

    const { data } = await getPlatformClient().get<{ result?: { collection?: CollectionMetadata } }>('/nfts/ListWalletCollectionNFTs', {
      params: { chainId: String(chainId), contractAddress: contract, address: account, limit: '1' },
      signal,
    });
    const collection = data.result?.collection;
    if (!collection || signal.aborted) return;

    if (!cached?.name && collection.name) entry.setState({ name: collection.name });
    if (!cached?.imageUrl) this.loadIcon(entry, collection.imageUrl);
  }

  private loadIcon(entry: AssetStore, url?: string | null): void {
    const { prepareIcon, signal } = this.request;
    if (!url || signal.aborted) return;

    let decoded = this.images.get(url);
    if (!decoded) {
      decoded = prepareIcon(url, signal);
      this.images.set(url, decoded);
    }
    this.artwork.push(
      decoded.then(loaded => {
        if (loaded && !signal.aborted) entry.setState({ icon: url });
      })
    );
  }

  private detailsFor(key: string): AssetStore {
    const existing = this.assets.get(key);
    if (existing) return existing;

    const store = createBaseStore<AssetDetails>(() => EMPTY_DETAILS);
    this.assets.set(key, store);
    return store;
  }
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
