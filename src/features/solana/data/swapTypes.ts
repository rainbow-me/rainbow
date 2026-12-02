import { type BaseEthSwapAsset, type SolanaSwapAsset, type SwapReview } from '@/features/solana/core/swap';
import { type EnabledSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { type PreparedRouteExecution } from '@rainbow-me/solana-sdk';

export type PreparedSwap = Omit<SwapReview, 'inputAsset' | 'prepared'> & {
  networkFeeLamports: bigint;
  account: EnabledSolanaAccount;
} & (
    | { sourceChain: 'evm'; inputAsset: BaseEthSwapAsset; prepared: PreparedRouteExecution<'evm'> }
    | { sourceChain: 'solana'; inputAsset: SolanaSwapAsset; prepared: PreparedRouteExecution<'solana'> }
  );
