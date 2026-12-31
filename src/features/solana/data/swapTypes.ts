import { type SwapReview } from '@/features/solana/core/swap';
import { type EnabledSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { type PreparedRouteExecution } from '@rainbow-me/solana-sdk';

export type PreparedSwap = Omit<SwapReview, 'prepared'> & {
  /** The most the wallet can pay to send the swap, in the smallest unit of the source network's native token. Zero for a gasless route. */
  networkFee: bigint;
  /** What the wallet will likely pay, for display. Lower than `networkFee` on EVM, where that uses the maximum gas price. */
  estimatedNetworkFee: bigint;
  /** SOL the wallet needs besides the fee and input: rent for accounts the swap opens, and its minimum balance. Zero on EVM or gasless. */
  accountReserve: bigint;
  hasEnoughFundsForGas: boolean;
  account: EnabledSolanaAccount;
} & (
    | { sourceChain: 'evm'; willDelegate: boolean; prepared: PreparedRouteExecution<'evm'> }
    | { sourceChain: 'solana'; prepared: PreparedRouteExecution<'solana'> }
  );
