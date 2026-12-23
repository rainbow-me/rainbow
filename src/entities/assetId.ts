import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { isSolanaAssetId } from '@/features/solana/core/assetId';

export function getUniqueId(address: string, chainId: SupportedChainId): string {
  'worklet';
  return `${address}_${chainId}`;
}

export function normalizeAssetId(uniqueId: string): string {
  return isSolanaAssetId(uniqueId) ? uniqueId : uniqueId.toLowerCase();
}
