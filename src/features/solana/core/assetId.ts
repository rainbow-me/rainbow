import { SOLANA_CHAIN_ID } from './chainId';

export function isSolanaAssetId(uniqueId: string): boolean {
  return uniqueId.endsWith(`_${SOLANA_CHAIN_ID}`);
}
