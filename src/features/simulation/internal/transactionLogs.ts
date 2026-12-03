import * as AbiEvent from 'ox/AbiEvent';
import * as Address from 'ox/Address';
import type { Rpc } from 'ox/Log';

import { getPermit2Candidate } from '../permit2';
import type { DiscoveredAssets } from '../types';
import { readPermit2Event, type Permit2Activity } from './permit2';

/** The receipt fields that identify an emitted event. */
export type EventLog = Pick<Rpc, 'address' | 'topics' | 'data'>;

/** Wallet-relevant state identified by standard token events. Collections are non-empty; ERC-721 movements are netted. */
export type TokenActivity = {
  address: Address.Address;
  erc20Balance: boolean;
  erc721Transfers?: Map<bigint, bigint>;
  erc1155Balances?: Set<bigint>;
  allowances?: Set<Address.Address>;
  permit2?: Permit2Activity;
  tokenApprovals?: Set<bigint>;
  operatorApprovals?: Set<Address.Address>;
};

type WalletActivity = { native: bigint; tokens: Map<string, TokenActivity> };

const TRANSFER = AbiEvent.from('event Transfer(address indexed from, address indexed to, uint256 value)');
const NFT_TRANSFER = AbiEvent.from('event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)');

const TRANSFER_SINGLE = AbiEvent.from(
  'event TransferSingle(address indexed operator, address indexed from, address indexed to, uint256 id, uint256 value)'
);
const TRANSFER_BATCH = AbiEvent.from(
  'event TransferBatch(address indexed operator, address indexed from, address indexed to, uint256[] ids, uint256[] values)'
);

const APPROVAL = AbiEvent.from('event Approval(address indexed owner, address indexed spender, uint256 value)');
const NFT_APPROVAL = AbiEvent.from('event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId)');
const APPROVAL_FOR_ALL = AbiEvent.from('event ApprovalForAll(address indexed owner, address indexed operator, bool approved)');

const DEPOSIT = AbiEvent.from('event Deposit(address indexed dst, uint256 wad)');
const WITHDRAWAL = AbiEvent.from('event Withdrawal(address indexed src, uint256 wad)');

/** The event signature plus two indexed addresses and an indexed token ID. */
const ERC721_TRANSFER_OR_APPROVAL_TOPIC_COUNT = 4;

const NATIVE_TRANSFER = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
const PROTOCOL_TRANSFER = '0xfffffffffffffffffffffffffffffffffffffffe';

/**
 * Discovers token reads and native movement in execution order, including NFT approval clearing.
 */
export function collectWalletActivity(
  logs: readonly EventLog[],
  wallet: Address.Address,
  chainId: number
): { native: bigint; tokens: TokenActivity[] } {
  const permit2 = getPermit2Candidate(chainId);
  const tokens = new Map<string, TokenActivity>();
  const activity = { native: 0n, tokens };

  for (const log of logs) {
    switch (log.topics[0]) {
      case AbiEvent.getSelector(TRANSFER):
        recordTransfer(activity, log, wallet);
        break;

      case AbiEvent.getSelector(TRANSFER_SINGLE): {
        const event = decodeEvent(TRANSFER_SINGLE, log);
        if (event && involvesWallet(event, wallet)) {
          (getToken(tokens, log.address).erc1155Balances ??= new Set()).add(event.id);
        }
        break;
      }

      case AbiEvent.getSelector(TRANSFER_BATCH): {
        const event = decodeEvent(TRANSFER_BATCH, log);
        if (!event || !involvesWallet(event, wallet)) break;

        const token = getToken(tokens, log.address);
        for (const id of event.ids) (token.erc1155Balances ??= new Set()).add(id);
        break;
      }

      case AbiEvent.getSelector(APPROVAL):
        recordApproval(tokens, log, wallet);
        break;

      case AbiEvent.getSelector(APPROVAL_FOR_ALL): {
        const event = decodeEvent(APPROVAL_FOR_ALL, log);
        if (event && Address.isEqual(wallet, event.owner)) {
          (getToken(tokens, log.address).operatorApprovals ??= new Set()).add(event.operator);
        }
        break;
      }

      case AbiEvent.getSelector(DEPOSIT): {
        const event = decodeEvent(DEPOSIT, log);
        if (event && Address.isEqual(wallet, event.dst)) getToken(tokens, log.address).erc20Balance = true;
        break;
      }

      case AbiEvent.getSelector(WITHDRAWAL): {
        const event = decodeEvent(WITHDRAWAL, log);
        if (event && Address.isEqual(wallet, event.src)) getToken(tokens, log.address).erc20Balance = true;
        break;
      }

      default: {
        const approval = readPermit2Event(log, permit2, wallet);
        if (!approval) break;

        const token = getToken(tokens, approval.token);
        (token.permit2 ??= { address: permit2, spenders: new Set() }).spenders.add(approval.spender);
        break;
      }
    }
  }

  const active: TokenActivity[] = [];

  for (const token of tokens.values()) {
    if (hasFungibleActivity(token) || token.erc721Transfers || token.erc1155Balances || token.tokenApprovals || token.operatorApprovals) {
      active.push(token);
    }
  }

  return { native: activity.native, tokens: active };
}

/**
 * Identifies assets touched by standard events, without claiming a final balance
 * or allowance change. NFT transfers and approvals may identify the same item.
 */
export function getDiscoveredAssets(activity: ReturnType<typeof collectWalletActivity>): DiscoveredAssets {
  const tokens: DiscoveredAssets['tokens'] = [];
  const nfts: DiscoveredAssets['nfts'] = [];
  const collections: Address.Address[] = [];

  for (const token of activity.tokens) {
    if (hasFungibleActivity(token)) {
      tokens.push({ address: token.address, balanceMayChange: token.erc20Balance });
    }

    if (token.operatorApprovals) collections.push(token.address);
    if (!token.erc721Transfers && !token.erc1155Balances && !token.tokenApprovals) continue;

    const ids = new Set(token.erc721Transfers?.keys());
    token.erc1155Balances?.forEach(id => ids.add(id));
    token.tokenApprovals?.forEach(id => ids.add(id));

    for (const id of ids) nfts.push({ address: token.address, tokenId: id.toString() });
  }

  return { nativeBalanceChanged: activity.native !== 0n, tokens, nfts, collections };
}

/**
 * Fungible movements and permissions share one token identity and decimal scale.
 */
export function hasFungibleActivity(token: TokenActivity): boolean {
  return token.erc20Balance || !!token.allowances || !!token.permit2;
}

// ============ Shared Event Signatures ======================================== //

function recordTransfer(activity: WalletActivity, log: EventLog, wallet: Address.Address): void {
  const tokens = activity.tokens;

  if (log.topics.length === ERC721_TRANSFER_OR_APPROVAL_TOPIC_COUNT) {
    const event = decodeEvent(NFT_TRANSFER, log);
    if (!event) return;

    const existing = tokens.get(log.address.toLowerCase());
    if (existing?.tokenApprovals?.delete(event.tokenId) && !existing.tokenApprovals.size) {
      delete existing.tokenApprovals;
    }

    const amount = transferAmount(wallet, event.from, event.to, 1n);
    if (amount === 0n) return;

    const token = existing ?? getToken(tokens, log.address);
    const total = (token.erc721Transfers?.get(event.tokenId) ?? 0n) + amount;

    if (total !== 0n) {
      (token.erc721Transfers ??= new Map()).set(event.tokenId, total);
    } else if (token.erc721Transfers) {
      token.erc721Transfers.delete(event.tokenId);
      if (!token.erc721Transfers.size) delete token.erc721Transfers;
    }

    return;
  }

  const event = decodeEvent(TRANSFER, log);
  if (!event || !involvesWallet(event, wallet)) return;

  if (Address.isEqual(log.address, NATIVE_TRANSFER) || Address.isEqual(log.address, PROTOCOL_TRANSFER)) {
    activity.native += transferAmount(wallet, event.from, event.to, event.value);
  } else {
    getToken(tokens, log.address).erc20Balance = true;
  }
}

function recordApproval(tokens: Map<string, TokenActivity>, log: EventLog, wallet: Address.Address): void {
  if (log.topics.length === ERC721_TRANSFER_OR_APPROVAL_TOPIC_COUNT) {
    const event = decodeEvent(NFT_APPROVAL, log);
    if (event && Address.isEqual(wallet, event.owner)) {
      (getToken(tokens, log.address).tokenApprovals ??= new Set()).add(event.tokenId);
    }
    return;
  }

  const event = decodeEvent(APPROVAL, log);
  if (event && Address.isEqual(wallet, event.owner)) {
    (getToken(tokens, log.address).allowances ??= new Set()).add(event.spender);
  }
}

// ============ Wallet Activity ================================================ //

function getToken(tokens: Map<string, TokenActivity>, address: Address.Address): TokenActivity {
  const key = address.toLowerCase();
  const existing = tokens.get(key);
  if (existing) return existing;

  const token: TokenActivity = { address, erc20Balance: false };
  tokens.set(key, token);

  return token;
}

function involvesWallet(event: { from: Address.Address; to: Address.Address }, wallet: Address.Address): boolean {
  return Address.isEqual(wallet, event.from) || Address.isEqual(wallet, event.to);
}

function transferAmount(wallet: Address.Address, from: Address.Address, to: Address.Address, amount: bigint): bigint {
  return (Address.isEqual(wallet, to) ? amount : 0n) - (Address.isEqual(wallet, from) ? amount : 0n);
}

function decodeEvent<const Event extends AbiEvent.AbiEvent>(event: Event, log: EventLog) {
  try {
    return AbiEvent.decode(event, log);
  } catch {
    return null;
  }
}
