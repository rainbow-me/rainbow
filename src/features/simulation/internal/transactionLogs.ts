import * as AbiEvent from 'ox/AbiEvent';
import * as Address from 'ox/Address';
import type { Rpc } from 'ox/Log';

import { getPermit2Candidate } from '../permit2';
import type { DiscoveredAssets, NativeAsset, SimulationTransaction, WalletCall } from '../types';
import { recordAllowanceRequest, type AllowanceRequest } from './allowanceRequests';
import { readPermit2Event, type Permit2Activity } from './permit2';

/** The receipt fields that identify an emitted event. */
export type EventLog = Pick<Rpc, 'address' | 'topics' | 'data'>;

/** Wallet-relevant state identified by standard token events. Collections are non-empty; ERC-721 movements are netted. */
export type TokenActivity = {
  address: Address.Address;
  erc20Balance: boolean;
  erc721Transfers?: Map<bigint, bigint>;
  erc1155Balances?: Set<bigint>;
  allowances?: Map<Address.Address, AllowanceRequest | undefined>;
  permit2?: Permit2Activity;
  tokenApprovals?: Set<bigint>;
  operatorApprovals?: Set<Address.Address>;
};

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

const TRACED_NATIVE_TRANSFER = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
const PROTOCOL_NATIVE_TRANSFER = '0xfffffffffffffffffffffffffffffffffffffffe';

/**
 * Discovers wallet activity from execution logs and pairs each ERC-20 allowance
 * with any change the wallet requested for that token and spender.
 */
export function collectWalletActivity(
  logs: readonly EventLog[],
  { from: wallet, chainId }: Pick<SimulationTransaction, 'from' | 'chainId'>,
  nativeAsset: NativeAsset,
  calls: readonly WalletCall[] = []
): { native: bigint | null; tokens: TokenActivity[] } {
  const permit2 = getPermit2Candidate(chainId);
  const tokens = new Map<string, TokenActivity>();
  const fungibleTransfers = new FungibleTransfers(wallet, nativeAsset, tokens);

  for (const log of logs) {
    switch (log.topics[0]) {
      case AbiEvent.getSelector(TRANSFER):
        if (log.topics.length === ERC721_TRANSFER_OR_APPROVAL_TOPIC_COUNT) {
          recordNftTransfer(tokens, log, wallet);
        } else {
          fungibleTransfers.record(log);
        }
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

  for (const { to, data } of calls) {
    if (!to || !data) continue;

    const allowances = tokens.get(to.toLowerCase())?.allowances;
    if (allowances) recordAllowanceRequest(allowances, wallet, data);
  }

  const active: TokenActivity[] = [];

  for (const token of tokens.values()) {
    if (hasFungibleActivity(token) || token.erc721Transfers || token.erc1155Balances || token.tokenApprovals || token.operatorApprovals) {
      active.push(token);
    }
  }

  return { native: fungibleTransfers.nativeDelta, tokens: active };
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

  return { nativeBalanceChanged: activity.native !== null && activity.native !== 0n, tokens, nfts, collections };
}

/**
 * Fungible movements and permissions share one token identity and decimal scale.
 */
export function hasFungibleActivity(token: TokenActivity): boolean {
  return token.erc20Balance || !!token.allowances || !!token.permit2;
}

// ============ Shared Event Signatures ======================================== //

class FungibleTransfers {
  private readonly nativeERC20: string | undefined;

  private tracedDelta = 0n;
  private protocolDelta: bigint | undefined;
  private movedViaERC20 = false;

  constructor(
    private readonly wallet: Address.Address,
    nativeAsset: NativeAsset,
    private readonly tokens: Map<string, TokenActivity>
  ) {
    this.nativeERC20 = nativeAsset.erc20Address?.toLowerCase();
  }

  /**
   * Protocol transfers into or out of the wallet take precedence, even if they net to zero.
   * Otherwise the trace is sufficient only if no funds moved through the ERC-20 interface.
   */
  get nativeDelta(): bigint | null {
    if (this.protocolDelta !== undefined) return this.protocolDelta;
    return this.movedViaERC20 ? null : this.tracedDelta;
  }

  record(log: EventLog): void {
    const event = decodeEvent(TRANSFER, log);
    if (!event) return;

    const delta = walletTransferDelta(this.wallet, event.from, event.to, event.value);
    if (delta === null) return;

    switch (log.address.toLowerCase()) {
      case TRACED_NATIVE_TRANSFER:
        this.tracedDelta += delta;
        return;

      case PROTOCOL_NATIVE_TRANSFER:
        if (delta !== 0n) this.protocolDelta = (this.protocolDelta ?? 0n) + delta;
        return;

      case this.nativeERC20:
        if (delta !== 0n) this.movedViaERC20 = true;
        return;

      default:
        getToken(this.tokens, log.address).erc20Balance = true;
    }
  }
}

function recordNftTransfer(tokens: Map<string, TokenActivity>, log: EventLog, wallet: Address.Address): void {
  const event = decodeEvent(NFT_TRANSFER, log);
  if (!event) return;

  const existing = tokens.get(log.address.toLowerCase());
  if (existing?.tokenApprovals?.delete(event.tokenId) && !existing.tokenApprovals.size) {
    delete existing.tokenApprovals;
  }

  const amount = walletTransferDelta(wallet, event.from, event.to, 1n);
  if (amount === null || amount === 0n) return;

  const token = existing ?? getToken(tokens, log.address);
  const netTransfer = (token.erc721Transfers?.get(event.tokenId) ?? 0n) + amount;
  const walletOwnershipChanged = netTransfer !== 0n;

  if (walletOwnershipChanged) {
    (token.erc721Transfers ??= new Map()).set(event.tokenId, netTransfer);
  } else if (token.erc721Transfers) {
    token.erc721Transfers.delete(event.tokenId);
    if (!token.erc721Transfers.size) delete token.erc721Transfers;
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
    (getToken(tokens, log.address).allowances ??= new Map()).set(event.spender, undefined);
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

function walletTransferDelta(wallet: Address.Address, from: Address.Address, to: Address.Address, amount: bigint): bigint | null {
  const received = Address.isEqual(wallet, to);
  if (Address.isEqual(wallet, from)) return received ? 0n : -amount;
  return received ? amount : null;
}

function decodeEvent<const Event extends AbiEvent.AbiEvent>(event: Event, log: EventLog) {
  try {
    return AbiEvent.decode(event, log);
  } catch {
    return null;
  }
}
