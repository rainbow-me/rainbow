import { type SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { type SupportedChainId } from './supportedChainId';

/** App network metadata, independent of an execution client. */
export type SupportedBackendNetwork<C extends SupportedChainId = SupportedChainId> = {
  id: C;
  name: string;
  testnet?: boolean;
  nativeCurrency: { name: string; symbol: string; decimals: number };
  rpcUrls: C extends typeof SOLANA_CHAIN_ID ? NetworkRpcUrls | undefined : NetworkRpcUrls;
  blockExplorers?: { default: { name: string; url: string } };
};

type NetworkRpcUrls = {
  default: { http: readonly string[] };
  public: { http: readonly string[] };
};
