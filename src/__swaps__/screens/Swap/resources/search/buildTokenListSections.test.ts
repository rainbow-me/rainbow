import { expect, it } from 'vitest';

import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { buildListSectionsData } from './buildTokenListSections';

const sol: SwapTokenListAsset = {
  address: NATIVE_SOL_ADDRESS,
  chainId: SOLANA_CHAIN_ID,
  uniqueId: `${NATIVE_SOL_ADDRESS}_${SOLANA_CHAIN_ID}`,
  name: 'Solana',
  symbol: 'SOL',
  decimals: 9,
  isNativeAsset: true,
  isVerified: true,
  highLiquidity: true,
  isRainbowCurated: false,
  networks: {},
};
const eth: SwapTokenListAsset = { ...sol, address: 'eth', chainId: 1, uniqueId: 'eth_1', name: 'Ethereum', symbol: 'ETH', decimals: 18 };
const base: SwapTokenListAsset = { ...eth, chainId: 8453, uniqueId: 'eth_8453' };
const empty = {
  bridgeAsset: null,
  verifiedAssets: undefined,
  unverifiedAssets: null,
  crosschainExactMatches: undefined,
  recentSwaps: undefined,
  popularAssets: undefined,
};

it('uses the same recent, favorite and verified sections for both families, deduplicating by deployment', () => {
  const list = buildListSectionsData({
    combinedData: { ...empty, recentSwaps: [{ ...sol, swappedAt: 1 }], verifiedAssets: [sol, eth, base] },
    favoritesList: [sol, eth],
    filteredBridgeAssetAddress: undefined,
  });
  expect(list.filter(item => item.listItemType === 'header').map(item => item.id)).toEqual(['recent', 'favorites', 'verified']);
  expect(list.filter(item => item.listItemType === 'coinRow').map(item => [item.uniqueId, item.sectionId])).toEqual([
    [sol.uniqueId, 'recent'],
    [eth.uniqueId, 'favorites'],
    [base.uniqueId, 'verified'],
  ]);
});
it('preserves mixed-chain backend rank inside the usual other-networks section', () => {
  const list = buildListSectionsData({
    combinedData: { ...empty, crosschainExactMatches: [base, sol, eth] },
    favoritesList: undefined,
    filteredBridgeAssetAddress: undefined,
  });
  expect(list.filter(item => item.listItemType === 'coinRow').map(item => item.uniqueId)).toEqual([
    base.uniqueId,
    sol.uniqueId,
    eth.uniqueId,
  ]);
  expect(list[0]).toMatchObject({ listItemType: 'header', id: 'other_networks' });
});
it('includes a Solana-only result in actual list data and returns an empty list only with no matches', () => {
  expect(
    buildListSectionsData({
      combinedData: { ...empty, verifiedAssets: [sol] },
      favoritesList: undefined,
      filteredBridgeAssetAddress: undefined,
    })
  ).toHaveLength(2);
  expect(buildListSectionsData({ combinedData: empty, favoritesList: undefined, filteredBridgeAssetAddress: undefined })).toEqual([]);
});
