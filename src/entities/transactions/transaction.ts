import { type BigNumberish } from '@ethersproject/bignumber';
import { type BytesLike } from '@ethersproject/bytes';
import { type TransactionResponse } from '@ethersproject/providers';
import { type Hash } from 'viem';

import { type ChainId, type Network } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type Transaction } from '@/features/positions/types/generated/transaction/transaction';
import { type SwapMetadata } from '@/raps/references';
import type { AddCashCurrencyAsset } from '@/references/constants';
import { type AddysAsset, type ParsedAsset } from '@/resources/assets/types';
import { type RelayExecutionStatus, type RelayOnchainEvidence } from '@rainbow-me/solana-sdk';
import { type SwapType } from '@rainbow-me/swaps';

import { type ProtocolType } from '../protocolTypes';
import { type ParsedAddressAsset, type ZerionAsset } from '../tokens';
import { type UniqueAsset } from '../uniqueAssets';
import { type EthereumAddress } from '../wallet';

export enum TransactionDirection {
  IN = 'in',
  OUT = 'out',
  SELF = 'self',
}

export enum TransactionStatus {
  confirmed = 'confirmed',
  failed = 'failed',
  pending = 'pending',
}

export interface RainbowTransaction {
  blockNumber?: number;
  confirmations?: number;
  address?: string;
  amount?: string;
  asset?:
    | (ParsedAsset &
        (
          | {
              id?: string;
              contractAddress: never;
            }
          | {
              id?: string;
              contractAddress?: UniqueAsset['contractAddress'];
            }
        ))
    | null;
  balance?: {
    amount: string;
    display: string;
  } | null;
  chainId: SupportedChainId;
  changes?: Array<
    | {
        asset: ParsedAddressAsset;
        direction: TransactionDirection;
        address_from?: string;
        address_to?: string;
        value?: number | string;
        price?: number | string;
      }
    | undefined
  >;
  contract?: {
    name: string;
    iconUrl?: string;
  };
  direction?: TransactionDirection;
  description?: string;
  data?: string | BytesLike; // for pending tx
  from: EthereumAddress | null;
  gasLimit?: BigNumberish;
  gasPrice?: BigNumberish;
  maxFeePerGas?: BigNumberish;
  maxPriorityFeePerGas?: BigNumberish;
  hash: string;
  minedAt?: number | null;
  name?: string | null;
  native?: {
    amount: string;
    display: string;
  };
  network: string;
  nft?: UniqueAsset;
  nonce?: number | null;
  protocol?: ProtocolType | null;
  approvalAmount?: 'UNLIMITED' | string;
  ensCommitRegistrationName?: string;
  ensRegistration?: boolean;
  sourceAmount?: string; // for purchases
  status: TransactionStatus;
  swap?: {
    type: SwapType;
    toChainId: ChainId;
    fromChainId: ChainId;
    isBridge: boolean;
  };
  symbol?: string | null;
  timestamp?: number; // for purchases
  title: string;
  to: EthereumAddress | null;
  transferId?: string; // for purchases
  txTo?: EthereumAddress | null;
  type: TransactionType;
  value?: BigNumberish; // for pending tx
  fee?: RainbowTransactionFee;
  explorerLabel?: string;
  explorerUrl?: string;
  /** Relay execution id when the transaction originated from managed relay execution. */
  relayExecutionId?: string;
  /** Present only for executions created through the v2 relay. */
  relayV2?: {
    status: RelayExecutionStatus | 'SUBMISSION_UNCERTAIN';
    expiresAtMs: number;
    onchain?: RelayOnchainEvidence;
  };
  /** Destination-chain hashes the relay has reported for a managed crosschain execution. */
  relayDestinationTxHashes?: readonly Hash[];
  /** True when transaction uses batched execution (atomic swaps) - applies to both type 2 and type 4 */
  batch?: boolean;
  /** True when transaction includes a new EIP-7702 delegation (type 4 only) */
  delegation?: boolean;
}

/** Transaction whose final execution status is known. */
export type SettledTransaction = RainbowTransaction & {
  status: TransactionStatus.confirmed | TransactionStatus.failed;
};

/** Settled transaction with required indexed block metadata. */
export type MinedTransaction = SettledTransaction & {
  blockNumber: number;
  minedAt: number;
  confirmations: number;
  gasUsed?: string;
};

export type NewTransaction = Omit<RainbowTransaction, 'title' | 'changes'> & {
  amount?: string;
  gasLimit?: BigNumberish;
  changes?: Array<
    | {
        asset: ParsedAddressAsset;
        direction: TransactionDirection;
        address_from?: string;
        address_to?: string;
        value?: number | string;
        price?: number | string;
      }
    | undefined
  >;

  swap?: {
    type: SwapType;
    fromChainId: ChainId;
    toChainId: ChainId;
    isBridge: boolean;
  };
  meta?: SwapMetadata;
  nonce: number;
};

export interface RainbowTransactionFee {
  value: {
    amount: string;
    display: string;
  };
  native?: {
    amount: string;
    display: string;
  };
}

export interface NewTransactionOrAddCashTransaction extends Omit<NewTransaction, 'asset'> {
  // Although the type of `asset` really represents
  // `ParsedAddressAsset | AddCashCurrencyAsset | null`, it is more
  // convenient for typing purposes to use
  // `Partial<ParsedAddressAsset> & AddCashCurrencyAsset` with the implication
  // that all of the `ParsedAddressAsset` fields would be undefined.
  // Statements such as `transaction?.asset?.price?.value` would fail to
  // compile without the partial since `AddCashCurrencyAsset` does not have the
  // key `price`, even though the statement is safe.
  asset: ParsedAddressAsset | (Partial<ParsedAddressAsset> & AddCashCurrencyAsset) | null;
}

export type MinimalTransactionDetails = Pick<RainbowTransaction, 'minedAt' | 'hash' | 'type' | 'network' | 'from' | 'to' | 'status'>;

export type TransactionChanges = (
  | {
      asset: ParsedAsset;
      value: number | undefined;
      direction: TransactionDirection;
      address_from: string;
      address_to: string;
      price: number;
    }
  | undefined
)[];
/**
 * Metadata for a message from the Zerion API.
 */
export interface MessageMeta {
  address?: string;
  currency?: string;
  cut_off?: number;
  status?: string;
  chain_id?: Network; // L2
  chain_ids?: ChainId[]; // v3 consolidated
  chain_ids_with_errors?: ChainId[]; // v3 consolidated
  asset_codes?: string;
  next_page_cursor?: string;
}

/**
 * A message from the Zerion API indicating that assets were received.
 */
export interface AddressAssetsReceivedMessage {
  payload?: {
    assets?: {
      asset: ZerionAsset;
      quantity: string;
      small_balances?: boolean;
    }[];
  };
  meta?: MessageMeta;
}

/**
 * A message from the Zerion API indicating that transaction data was received.
 */
export interface TransactionsReceivedMessage {
  payload?: {
    transactions?: Transaction[];
  };
  meta?: MessageMeta;
}

/**
 * A message from the Zerion API indicating that asset price data was received
 */
export interface AssetPricesReceivedMessage {
  payload?: {
    prices?: {
      [id: string]: ZerionAsset;
    };
  };
  meta?: MessageMeta;
}

export type PendingTransaction = RainbowTransaction & {
  status: TransactionStatus.pending;
};

export const TransactionTypeMap = {
  withoutChanges: ['cancel', 'contract_interaction', 'delegate', 'deployment', 'approve', 'revoke', 'revoke_delegation', 'speed_up'],
  withChanges: [
    'sale',
    'bridge',
    'airdrop',
    'wrap',
    'unwrap',
    'bid',
    'burn',
    'send',
    'receive',
    'withdraw',
    'deposit',
    'mint',
    'swap',
    'borrow',
    'claim',
    'repay',
    'stake',
    'unstake',
    'purchase',
    'launch',
  ],
} as const;

export type TransactionWithChangesType = (typeof TransactionTypeMap.withChanges)[number];
export type TransactionWithoutChangesType = (typeof TransactionTypeMap.withoutChanges)[number];

export type TransactionType = TransactionWithChangesType | TransactionWithoutChangesType;

export function isValidTransactionStatus(status: unknown): status is TransactionStatus {
  return status === TransactionStatus.confirmed || status === TransactionStatus.failed || status === TransactionStatus.pending;
}

/**
 * Narrows a transaction to a pending transaction.
 */
export function isPendingTransaction(transaction: RainbowTransaction): transaction is PendingTransaction {
  return transaction.status === TransactionStatus.pending;
}

export function shouldPreserveLocalAssetData(local: RainbowTransaction, incoming: RainbowTransaction): boolean {
  return Boolean((local.asset || local.changes?.length) && !incoming.asset && !incoming.changes?.length);
}

/**
 * Builds a transaction `title` from a transaction `type` and `status`.
 */
export function buildTransactionTitle(type: TransactionType, status: TransactionStatus): string {
  return `${type}.${status}`;
}

export interface ExecuteRapResponse extends TransactionResponse {
  errorMessage?: string;
}

/**
 * Returns true when the wallet can replace the pending transaction with the
 * same nonce.
 *
 * Managed relay executions are excluded because the relay, not the wallet,
 * owns onchain submission.
 */
export function canReplacePendingTransaction({
  accountAddress,
  transaction,
}: {
  accountAddress: string | undefined;
  transaction: RainbowTransaction;
}): boolean {
  const isOutgoing = transaction.from?.toLowerCase() === accountAddress?.toLowerCase();
  return transaction.status === TransactionStatus.pending && isOutgoing && !transaction.relayExecutionId;
}

/**
 * Returns true while a managed relay execution is still waiting for
 * its first onchain transaction hash.
 */
export function isAwaitingRelayTransactionHash(transaction: Pick<RainbowTransaction, 'hash' | 'relayExecutionId'>): boolean {
  return typeof transaction.relayExecutionId === 'string' && transaction.hash === transaction.relayExecutionId;
}

/**
 * Returns true when a confirmed transaction has an onchain hash instead
 * of a managed relay placeholder.
 */
export function hasConfirmedOnchainHash(transaction: Pick<RainbowTransaction, 'hash' | 'relayExecutionId' | 'status'>): boolean {
  return transaction.status === TransactionStatus.confirmed && !isAwaitingRelayTransactionHash(transaction);
}

export type TransactionApiResponse = {
  status: TransactionStatus;
  id: Hash;
  hash: Hash;
  network: Network;
  protocol?: string;
  direction?: TransactionDirection;
  address_from?: string;
  address_to?: string;
  // nonce will ALWAYS be -2 when the transaction is *not* from the wallet user
  nonce: number;
  changes: Array<
    | {
        asset: AddysAsset;
        value: number | null;
        direction: TransactionDirection;
        address_from: string;
        address_to: string;
        price: number;
      }
    | undefined
  >;
  fee: {
    value: number;
    price: number;

    // Fee Details are only available on the tx by hash endpoint
    // (won't be available on the consolidated txs list)
    details?: {
      type: 0 | 2;
      type_label: 'legacy' | 'eip-1559';
      gas_price: number;
      gas_limit: number;
      gas_used: number;
      max_fee: number;
      max_priority_fee: number;
      base_fee: number;
      max_base_fee: number;
      rollup_fee_details: {
        l1_fee: number;
        l1_fee_scalar: number;
        l1_gas_price: number;
        l1_gas_used: number;
        l2_fee: number;
      };
    };
  };
  block_confirmations?: number; // also only available on the tx by hash endpoint
  meta: {
    contract_name?: string;
    contract_icon_url?: string;
    type?: TransactionType;
    action?: string;
    asset?: AddysAsset;
    quantity?: 'UNLIMITED' | string;
    explorer_label?: string;
    explorer_url?: string;
  };
  block_number?: number;
  mined_at?: number;
};

export type PaginatedTransactionsApiResponse = Omit<TransactionApiResponse, 'fee'> & {
  fee: Omit<TransactionApiResponse['fee'], 'details'>;
};
