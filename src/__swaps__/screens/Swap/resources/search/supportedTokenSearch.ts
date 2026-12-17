import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import {
  getTokenSearchItems,
  toSwapSearchAssetDeployments,
  type ChainSearchResults,
  type NativeAssetByChain,
  type TokenSearchResult,
} from '@/features/token-search/core/tokenSearch';

// Keep backend item ranking; chain families share the same verification and cross-chain rules.
export function getSwapSearchResults(
  result: TokenSearchResult,
  chainId: SupportedChainId,
  nativeAssets: NativeAssetByChain,
  includeSolana: boolean,
  query?: string
): ChainSearchResults & { crosschain: SwapTokenListAsset[] } {
  const sections: ChainSearchResults & { crosschain: SwapTokenListAsset[] } = { verified: [], unverified: [], crosschain: [] };
  const text = query?.trim().replace(/^\$/, '');
  const normalizedText = text?.toLowerCase();
  for (const item of getTokenSearchItems(result)) {
    const deployments = toSwapSearchAssetDeployments(item, nativeAssets, includeSolana);
    const selected = deployments.find(asset => asset.chainId === chainId);
    if (selected) (selected.isVerified ? sections.verified : sections.unverified).push(selected);
    else if (text) {
      const first = deployments.find(asset => asset.decimals > 0) ?? deployments[0];
      if (
        first?.isVerified &&
        (first.symbol.toLowerCase() === normalizedText ||
          first.name.toLowerCase() === normalizedText ||
          deployments.some(asset =>
            asset.chainId === SOLANA_CHAIN_ID ? asset.address === text : asset.address.toLowerCase() === normalizedText
          ))
      )
        sections.crosschain.push(first);
    }
  }
  return sections;
}
