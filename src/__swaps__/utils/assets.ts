import { type ParsedAsset, type ParsedSearchAsset, type ParsedUserAsset } from '@/__swaps__/types/assets';
import { type SearchAsset } from '@/__swaps__/types/search';
import { getUniqueId } from '@/entities/assetId';
import type { RainbowToken } from '@/entities/tokens';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { isNativeAsset } from '@/handlers/assets';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import isLowerCaseMatch from '@/utils/isLowerCaseMatch';

export const isSameAsset = (a1: Pick<ParsedAsset, 'chainId' | 'address'>, a2: Pick<ParsedAsset, 'chainId' | 'address'>) =>
  +a1.chainId === +a2.chainId && isLowerCaseMatch(a1.address, a2.address);

export const parseSearchAsset = ({
  assetWithPrice,
  searchAsset,
  userAsset,
}: {
  assetWithPrice?: Partial<ParsedAsset>;
  searchAsset: ParsedSearchAsset | SearchAsset;
  userAsset?: ParsedUserAsset;
}): ParsedSearchAsset => ({
  ...searchAsset,
  isNativeAsset: isNativeAsset(searchAsset.address, searchAsset.chainId),
  address: searchAsset.address,
  chainId: searchAsset.chainId,
  chainName: useBackendNetworksStore.getState().getChainsName()[searchAsset.chainId],
  native: {
    balance: userAsset?.native.balance || {
      amount: '0',
      display: '0.00',
    },
    price: assetWithPrice?.native?.price || userAsset?.native?.price,
  },
  price: assetWithPrice?.price || userAsset?.price,
  balance: userAsset?.balance || { amount: '0', display: '0.00' },
  icon_url: userAsset?.icon_url || assetWithPrice?.icon_url || searchAsset?.icon_url,
  colors: userAsset?.colors || assetWithPrice?.colors || searchAsset?.colors,
  type: userAsset?.type || assetWithPrice?.type || searchAsset?.type,
});

export function transformRainbowTokenToParsedSearchAsset(asset: RainbowToken<ChainId>): ParsedSearchAsset {
  const networks = asset.networks;
  const chainsName = useBackendNetworksStore.getState().getChainsName();
  const chainId = asset.chainId;
  const uniqueId = getUniqueId(asset.address, chainId);
  const userAsset = useUserAssetsStore.getState().userAssets.get(uniqueId);

  return parseSearchAsset({
    assetWithPrice: {
      ...asset,
      networks,
      uniqueId,
      chainId,
      chainName: chainsName[chainId],
      isNativeAsset: false,
      native: {},
    },
    searchAsset: {
      ...asset,
      uniqueId,
      chainId,
      chainName: chainsName[chainId],
      highLiquidity: asset.highLiquidity ?? false,
      isRainbowCurated: asset.isRainbowCurated ?? false,
      isVerified: asset.isVerified ?? false,
      mainnetAddress: asset.mainnetAddress ?? asset.mainnet_address,
      networks: networks ?? {},
    },
    userAsset,
  });
}
