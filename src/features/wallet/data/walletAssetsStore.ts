import { createDerivedStore, nullObject, shallowEqual } from '@storesjs/stores';

import type { ParsedSearchAsset } from '@/__swaps__/types/assets';
import { getUniqueId } from '@/entities/assetId';
import { usePositionsStore } from '@/features/positions/stores/positionsStore';
import { useUserAssetsStore } from '@/state/assets/userAssets';

const POSITION_ASSET_CATEGORIES = ['deposits', 'pools', 'stakes', 'borrows'] as const;
const EMPTY_HIDDEN_ASSETS: readonly ParsedSearchAsset[] = [];

/** Tracks receipt token IDs across positions so valuation ticks do not republish wallet holdings. */
const usePositionTokenIds = createDerivedStore(
  $ => {
    const positions = $(usePositionsStore, s => s.getData()?.positions);
    const ids: Partial<Record<string, true>> = nullObject();
    for (const protocol in positions) {
      const position = positions[protocol];
      for (const category of POSITION_ASSET_CATEGORIES) {
        for (const item of position[category]) {
          if (item.poolAddress) ids[getUniqueId(item.poolAddress.toLowerCase(), item.asset.chainId)] = true;
        }
      }
    }
    return ids;
  },
  { equalityFn: shallowEqual, lockDependencies: true }
);

/**
 * Wallet holdings split by visibility, excluding holdings represented
 * by positions. The balance includes only visible holdings.
 */
export const useWalletAssetsStore = createDerivedStore(
  $ => {
    const userAssets = $(useUserAssetsStore, s => s.userAssets);
    const hiddenAssetIds = $(useUserAssetsStore, s => s.hiddenAssets);
    const positionTokens = $(usePositionTokenIds, s => s);

    let assets = userAssets;
    let hiddenAssets: ParsedSearchAsset[] | undefined;
    let balance = 0;

    for (const [id, asset] of userAssets) {
      const isPositionToken = positionTokens[id];
      if (!isPositionToken && !hiddenAssetIds.has(id)) {
        balance += Number(asset.native.balance.amount) || 0;
        continue;
      }

      if (assets === userAssets) assets = new Map(userAssets);
      assets.delete(id);
      if (!isPositionToken) (hiddenAssets ??= []).push(asset);
    }

    return { assets, hiddenAssets: hiddenAssets ?? EMPTY_HIDDEN_ASSETS, balance };
  },
  { equalityFn: shallowEqual, lockDependencies: true }
);
