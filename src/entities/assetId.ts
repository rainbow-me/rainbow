import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { isSolanaAssetId } from '@/features/solana/core/assetId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

export function getUniqueId(address: string, chainId: SupportedChainId): string {
  'worklet';
  return `${chainId === SOLANA_CHAIN_ID ? address : address.toLowerCase()}_${chainId}`;
}

export function normalizeAssetId(uniqueId: string): string {
  return isSolanaAssetId(uniqueId) ? uniqueId : uniqueId.toLowerCase();
}
