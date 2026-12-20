import type { Address } from 'ox/Address';
import type { Hex } from 'ox/Hex';
import type { TransactionRequest } from 'ox/TransactionRequest';

/** An unsigned EVM transaction on the signing account’s selected chain. */
export type SimulationTransaction = TransactionRequest & { chainId: number; from: Address };

/** A call made by the signing wallet, directly or as part of a batch. */
export type WalletCall = Pick<SimulationTransaction, 'to' | 'data'>;

/** Native balance amounts use these decimals; ERC-20 allowances use the contract’s own decimals. */
export type NativeAsset = {
  symbol: string;
  decimals: number;
  /** ERC-20 interface to the native balance, not a wrapped token. */
  erc20Address?: Address;
};

type AssetByKind = {
  native: { kind: 'native'; label: string };
  token: { kind: 'token'; address: Address; label: string };
  nft: { kind: 'nft'; address: Address; tokenId: string; label: string };
  collection: { kind: 'collection'; address: Address; label: string };
};

/** Complete display label and asset identity; NFT labels already include the token ID. */
export type Asset<Kind extends keyof AssetByKind = keyof AssetByKind> = AssetByKind[Kind];

/**
 * Assets identified by execution before balance and allowance measurements.
 * A candidate need not produce a final effect.
 */
export type DiscoveredAssets = {
  nativeBalanceChanged: boolean;
  tokens: { address: Address; balanceMayChange: boolean }[];
  nfts: Pick<Asset<'nft'>, 'address' | 'tokenId'>[];
  collections: Address[];
};

/** Exact, unsigned display quantity. Base units are used only when decimals are unavailable. */
export type Amount = { value: string; unit: 'token' | 'base' };

type TransferAsset = Asset<'native' | 'token' | 'nft'>;

type ApprovalSlot = { asset: Asset<'token' | 'collection'>; spender: Address } | { asset: Asset<'nft'>; spender: null };

type GrantedPermission =
  | { asset: Asset<'token'>; quantity: Amount | 'unlimited' }
  | { asset: Asset<'nft'>; quantity: { value: '1'; unit: 'token' } }
  | { asset: Asset<'collection'>; quantity: 'all' };

/**
 * Authority granted to the spender through Permit2, independent of the token's approval to Permit2.
 * Active permissions include the last valid Unix second, or null for maximum duration.
 */
export type Permit2AllowanceEffect = { via: 'permit2'; asset: Asset<'token'>; spender: Address } & (
  | { action: 'approve'; quantity: Amount | 'unlimited'; expiresAt: number | null }
  | { action: 'reduceApproval'; quantity: Amount; expiresAt: number | null }
  | { action: 'revoke' }
  | { action: 'unavailable'; subject: 'approval' }
);

/**
 * Interpreted wallet effects. Permission quantities are resulting limits:
 * reduceApproval means reducing the limit to that quantity, not by it.
 */
export type Effect =
  | Permit2AllowanceEffect
  | { action: 'send' | 'receive'; asset: TransferAsset; quantity: Amount }
  | ({ action: 'approve'; spender: Address } & GrantedPermission)
  | { action: 'reduceApproval'; asset: Asset<'token'>; spender: Address; quantity: Amount }
  | ({ action: 'revoke' } & ApprovalSlot)
  | { action: 'unavailable'; subject: 'balance'; asset: TransferAsset }
  | ({ action: 'unavailable'; subject: 'approval' } & ApprovalSlot);

/** A reverted transaction has no wallet effects. RPC and measurement failures reject the operation. */
export type Simulation = { blockHash: Hex; gasUsed: bigint } & (
  | { status: 'success'; effects: Effect[] }
  | { status: 'reverted'; data: Hex; message: string }
);
