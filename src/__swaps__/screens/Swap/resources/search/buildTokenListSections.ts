import { type AssetToBuySectionId, type SwapTokenListAsset, type TokenToBuyListItem } from '@/__swaps__/types/search';
import { type RecentSwap } from '@/__swaps__/types/swap';
import isLowerCaseMatch from '@/utils/isLowerCaseMatch';

const MAX_POPULAR_RESULTS = 3;

const filterAssetsFromBridge = ({
  assets,
  filteredBridgeAssetAddress,
}: {
  assets: SwapTokenListAsset[] | undefined;
  filteredBridgeAssetAddress: string | undefined;
}): SwapTokenListAsset[] => assets?.filter(curatedAsset => !isLowerCaseMatch(curatedAsset?.address, filteredBridgeAssetAddress)) || [];

const filterAssetsFromRecentSwaps = ({
  assets,
  recentSwaps,
}: {
  assets: SwapTokenListAsset[] | undefined;
  recentSwaps: RecentSwap[] | undefined;
}): SwapTokenListAsset[] => (assets || []).filter(asset => !recentSwaps?.some(recent => recent.uniqueId === asset.uniqueId));

const filterAssetsFromPopularAssets = ({
  assets,
  popularAssets,
}: {
  assets: SwapTokenListAsset[] | undefined;
  popularAssets: SwapTokenListAsset[] | undefined;
}): SwapTokenListAsset[] => (assets || []).filter(asset => !popularAssets?.some(popular => popular.uniqueId === asset.uniqueId));

const filterAssetsFromBridgeAndRecent = ({
  assets,
  recentSwaps,
  filteredBridgeAssetAddress,
}: {
  assets: SwapTokenListAsset[] | undefined;
  recentSwaps: RecentSwap[] | undefined;
  filteredBridgeAssetAddress: string | undefined;
}): SwapTokenListAsset[] =>
  filterAssetsFromRecentSwaps({
    assets: filterAssetsFromBridge({ assets, filteredBridgeAssetAddress }),
    recentSwaps: recentSwaps,
  });

const filterAssetsFromBridgeAndRecentAndPopular = ({
  assets,
  recentSwaps,
  popularAssets,
  filteredBridgeAssetAddress,
}: {
  assets: SwapTokenListAsset[] | undefined;
  recentSwaps: RecentSwap[] | undefined;
  popularAssets: SwapTokenListAsset[] | undefined;
  filteredBridgeAssetAddress: string | undefined;
}): SwapTokenListAsset[] =>
  filterAssetsFromPopularAssets({
    assets: filterAssetsFromRecentSwaps({
      assets: filterAssetsFromBridge({ assets, filteredBridgeAssetAddress }),
      recentSwaps: recentSwaps,
    }),
    popularAssets,
  });

const filterAssetsFromFavoritesAndBridgeAndRecentAndPopular = ({
  assets,
  favoritesList,
  filteredBridgeAssetAddress,
  recentSwaps,
  popularAssets,
}: {
  assets: SwapTokenListAsset[] | undefined;
  favoritesList: SwapTokenListAsset[] | undefined;
  filteredBridgeAssetAddress: string | undefined;
  recentSwaps: RecentSwap[] | undefined;
  popularAssets: SwapTokenListAsset[] | undefined;
}): SwapTokenListAsset[] =>
  filterAssetsFromPopularAssets({
    assets: filterAssetsFromRecentSwaps({
      assets: filterAssetsFromBridge({ assets, filteredBridgeAssetAddress }),
      recentSwaps: recentSwaps,
    }),
    popularAssets,
  })?.filter(
    curatedAsset =>
      !favoritesList?.some(
        favorite =>
          curatedAsset.uniqueId === favorite.uniqueId ||
          (curatedAsset.chainId === favorite.chainId && curatedAsset.mainnetAddress === favorite.address)
      )
  ) || [];

export const buildListSectionsData = ({
  combinedData,
  favoritesList,
  filteredBridgeAssetAddress,
}: {
  combinedData: {
    bridgeAsset: SwapTokenListAsset | null;
    verifiedAssets: SwapTokenListAsset[] | undefined;
    unverifiedAssets: SwapTokenListAsset[] | null;
    crosschainExactMatches: SwapTokenListAsset[] | undefined;
    recentSwaps: RecentSwap[] | undefined;
    popularAssets: SwapTokenListAsset[] | undefined;
  };
  favoritesList: SwapTokenListAsset[] | undefined;
  filteredBridgeAssetAddress: string | undefined;
}): TokenToBuyListItem[] => {
  const formattedData: TokenToBuyListItem[] = [];

  const addSection = (id: AssetToBuySectionId, assets: SwapTokenListAsset[]) => {
    if (assets.length > 0) {
      formattedData.push({ listItemType: 'header', id, data: assets });
      assets.forEach(item => formattedData.push({ ...item, sectionId: id, listItemType: 'coinRow' }));
    }
  };

  if (combinedData.bridgeAsset) {
    addSection('bridge', [combinedData.bridgeAsset]);
  }

  if (combinedData.recentSwaps?.length) {
    const filteredRecents = filterAssetsFromBridge({
      assets: combinedData.recentSwaps,
      filteredBridgeAssetAddress,
    });

    addSection('recent', filteredRecents);
  }

  if (combinedData.popularAssets?.length) {
    const filteredPopular = filterAssetsFromBridgeAndRecent({
      assets: combinedData.popularAssets,
      recentSwaps: combinedData.recentSwaps,
      filteredBridgeAssetAddress,
    }).slice(0, MAX_POPULAR_RESULTS);
    addSection('popular', filteredPopular);
  }

  if (favoritesList?.length) {
    const filteredFavorites = filterAssetsFromBridgeAndRecentAndPopular({
      assets: favoritesList,
      filteredBridgeAssetAddress,
      recentSwaps: combinedData.recentSwaps,
      popularAssets: combinedData.popularAssets,
    });
    addSection('favorites', filteredFavorites);
  }

  if (combinedData.verifiedAssets?.length) {
    const filteredVerified = filterAssetsFromFavoritesAndBridgeAndRecentAndPopular({
      assets: combinedData.verifiedAssets,
      favoritesList,
      filteredBridgeAssetAddress,
      recentSwaps: combinedData.recentSwaps,
      popularAssets: combinedData.popularAssets,
    });
    addSection('verified', filteredVerified);
  }

  if (!formattedData.length && combinedData.crosschainExactMatches?.length) {
    const filteredCrosschain = filterAssetsFromFavoritesAndBridgeAndRecentAndPopular({
      assets: combinedData.crosschainExactMatches,
      favoritesList,
      filteredBridgeAssetAddress,
      recentSwaps: combinedData.recentSwaps,
      popularAssets: combinedData.popularAssets,
    });
    addSection('other_networks', filteredCrosschain);
  }

  if (combinedData.unverifiedAssets?.length) {
    const filteredUnverified = filterAssetsFromFavoritesAndBridgeAndRecentAndPopular({
      assets: combinedData.unverifiedAssets,
      favoritesList,
      filteredBridgeAssetAddress,
      recentSwaps: combinedData.recentSwaps,
      popularAssets: combinedData.popularAssets,
    });
    addSection('unverified', filteredUnverified);
  }

  return formattedData;
};
