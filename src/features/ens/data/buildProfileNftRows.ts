import { nullObject } from '@storesjs/stores';

import { CellType, type NftCell } from '@/components/asset-list/RecyclerAssetList2/core/ViewTypes';
import { type UniqueAsset } from '@/entities/uniqueAssets';
import { abbreviateAddress } from '@/features/address/core/formatAddress';
import { collectionIdFromUniqueId } from '@/features/nfts/core/uniqueId';
import * as i18n from '@/languages';

type ProfileNftGroups = {
  collections: Readonly<Record<string, readonly UniqueAsset[]>>;
  showcased: readonly UniqueAsset[];
};

/**
 * Groups the viewed address's visible holdings. Showcase may repeat a collection
 * member and accepts saved IDs from before the network prefix was added.
 */
export function groupProfileNfts(assets: readonly UniqueAsset[], showcase: readonly string[], hidden: readonly string[]): ProfileNftGroups {
  const hiddenIds = hidden.length ? new Set(hidden) : undefined;
  const showcaseIds = showcase.length ? new Set(showcase) : undefined;
  const collections: Record<string, UniqueAsset[]> = nullObject();
  const showcased: UniqueAsset[] = [];

  for (const asset of assets) {
    const id = asset.uniqueId;
    if (hiddenIds?.has(id)) continue;

    const collectionId = collectionIdFromUniqueId(id);
    (collections[collectionId] ??= []).push(asset);

    if (showcaseIds) {
      const legacyId = id.slice(id.indexOf('_') + 1);
      if (showcaseIds.has(id) || showcaseIds.has(legacyId)) showcased.push(asset);
    }
  }
  return { collections, showcased };
}

/**
 * Lists Showcase first, then collections in the order their first visible NFT appears.
 * Only open collections contribute member and spacing rows.
 */
export function buildProfileNftRows(groups: ProfileNftGroups, openCollections: ReadonlySet<string>): NftCell[] {
  const { collections, showcased } = groups;
  const rows: NftCell[] = [];
  if (showcased.length) {
    appendProfileCollection(rows, 'showcase', i18n.t(i18n.l.account.tab_showcase), showcased, openCollections);
  }

  for (const id in collections) {
    const members = collections[id];
    const first = members[0];
    const name = first.collectionName || abbreviateAddress(first.contractAddress);
    const image = first.images.lowResUrl ?? first.images.highResUrl ?? undefined;
    appendProfileCollection(rows, id, name, members, openCollections, image);
  }
  return rows;
}

function appendProfileCollection(
  rows: NftCell[],
  id: string,
  name: string,
  assets: readonly UniqueAsset[],
  openCollections: ReadonlySet<string>,
  image?: string
): void {
  const isOpen = openCollections.has(id);
  rows.push({ type: CellType.FAMILY_HEADER, uid: id, name, image, isOpen, total: assets.length });
  if (!isOpen) return;

  for (let index = 0; index < assets.length; index++) {
    const asset = assets[index];
    const uid = id === 'showcase' ? `showcase-${asset.uniqueId}` : asset.uniqueId;
    rows.push({ type: CellType.NFT, uid, asset, index });
  }
  rows.push({ type: CellType.NFT_SPACE_AFTER, uid: `${id}-space-after` });
}
