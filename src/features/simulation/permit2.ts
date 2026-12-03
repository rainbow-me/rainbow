import type { Address } from 'ox/Address';
import * as Bytes from 'ox/Bytes';
import { keccak256 } from 'ox/Hash';
import type { Hex } from 'ox/Hex';
import type { Http } from 'ox/RpcTransport';
import { domainSeparator } from 'ox/TypedData';

import { formatAmount } from './tokenDisplay';
import type { Amount } from './types';

const UNLIMITED = 2n ** 160n - 1n;
const MAX_EXPIRATION = 2 ** 48 - 1;

const CANONICAL_PERMIT2_ADDRESS = '0x000000000022D473030F116dDEE9F6B43aC78BA3';

const ZKSYNC_ERA_CHAIN_ID = 324;
const ZKSYNC_ERA_PERMIT2_ADDRESS = '0x0000000000225e31D15943971F47aD3022F714Fa';

/** @see https://explorer.zksync.io/address/0x0000000000225e31D15943971F47aD3022F714Fa#contract */
const ZKSYNC_ERA_PERMIT2_CODE_HASH = '0x821ac4f940bd54dc4ebb408c081c223657a6aba51b3e95f834c88ec29da3e5d6';

/**
 * The Solidity 0.8.17 build embeds the chain ID and EIP-712 domain
 * separator in its bytecode. The template hash uses zeros for both words.
 * @see https://sourcify.dev/server/v2/contract/1/0x000000000022D473030F116dDEE9F6B43aC78BA3?fields=compilation,runtimeBytecode
 */
const RUNTIME_SIZE = 9152;
const TEMPLATE_HASH = '0x463331fa7a0d5f07488e42c37b461bb56a822145c161a821fbafe7d4e916b546';
const CHAIN_ID_OFFSET = 6945;
const DOMAIN_SEPARATOR_OFFSET = 6983;
const WORD_SIZE = 32;

/**
 * Returns the expected Permit2 contract address for the chain.
 * {@link verifyPermit2} checks the bytecode at that address.
 */
export function getPermit2Candidate(chainId: number): Address {
  return chainId === ZKSYNC_ERA_CHAIN_ID ? ZKSYNC_ERA_PERMIT2_ADDRESS : CANONICAL_PERMIT2_ADDRESS;
}

/**
 * Returns true if the deployed bytecode matches a known Permit2 build.
 * Uses the latest block if `blockHash` is omitted. RPC errors propagate.
 */
export async function verifyPermit2(rpc: Http, chainId: number, blockHash?: Hex): Promise<boolean> {
  const address = getPermit2Candidate(chainId);
  const code = await rpc.request({ method: 'eth_getCode', params: [address, blockHash ? { blockHash } : 'latest'] });

  if (chainId === ZKSYNC_ERA_CHAIN_ID) return keccak256(code) === ZKSYNC_ERA_PERMIT2_CODE_HASH;
  if (code.length !== 2 + RUNTIME_SIZE * 2) return false;

  const runtime = Bytes.fromHex(code);
  const chain = runtime.subarray(CHAIN_ID_OFFSET, CHAIN_ID_OFFSET + WORD_SIZE);
  const domain = runtime.subarray(DOMAIN_SEPARATOR_OFFSET, DOMAIN_SEPARATOR_OFFSET + WORD_SIZE);

  if (!Bytes.isEqual(chain, Bytes.fromNumber(chainId, { size: WORD_SIZE }))) return false;
  const separator = domainSeparator({ name: 'Permit2', chainId, verifyingContract: address });
  if (!Bytes.isEqual(domain, Bytes.fromHex(separator))) return false;

  chain.fill(0);
  domain.fill(0);
  return keccak256(runtime, { as: 'Hex' }) === TEMPLATE_HASH;
}

/**
 * Formats the spending cap and its expiry. For a signed permit, pass
 * `details.expiration`; `sigDeadline` limits when the permit can be submitted.
 */
export function getPermit2Limit(
  amount: bigint,
  expiration: number,
  decimals: number | null
): {
  quantity: Amount | 'unlimited';
  expiresAt: number | null;
} {
  return {
    quantity: amount === UNLIMITED ? 'unlimited' : formatAmount(amount, decimals),
    expiresAt: getPermit2Expiry(expiration),
  };
}

/**
 * Returns the allowance's last valid Unix second, or `null` for the
 * maximum uint48 timestamp.
 */
export function getPermit2Expiry(expiration: number): number | null {
  return expiration === MAX_EXPIRATION ? null : expiration;
}
