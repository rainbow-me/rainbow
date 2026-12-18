import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { type ChainId } from './backendNetworks';

export type SupportedChainId = ChainId | typeof SOLANA_CHAIN_ID;

/** Restrict an already-supported chain ID to Ethereum RPC/execution callers. */
export function isEvmChainId(chainId: SupportedChainId): chainId is ChainId {
  'worklet';
  return chainId !== SOLANA_CHAIN_ID;
}
