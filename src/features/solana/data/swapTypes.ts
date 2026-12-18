import { type SwapReview } from '@/features/solana/core/swap';
import { type EnabledSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { type PreparedRouteExecution } from '@rainbow-me/solana-sdk';

export type PreparedSwap = Omit<SwapReview, 'prepared'> & {
  networkFeeLamports: bigint;
  account: EnabledSolanaAccount;
} & (
    | { sourceChain: 'evm'; willDelegate: boolean; prepared: PreparedRouteExecution<'evm'> }
    | { sourceChain: 'solana'; prepared: PreparedRouteExecution<'solana'> }
  );
