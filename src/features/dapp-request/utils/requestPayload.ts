import { toUtf8String } from '@ethersproject/strings';
import { decodeFunctionData, erc20Abi, isAddress, isHex, type Address } from 'viem';

import type { SimulationTransaction } from '@/features/simulation/types';
import { getPersonalSignPayload } from '@/features/wallet/core/personalMessage';

import { isSignTypedData, PERSONAL_SIGN } from './requestMethods';

/**
 * Selects the message paired with the signing account, even when the message itself
 * looks like an address. Typed data arriving as JSON objects uses the same JSON for display and signing.
 */
export function getSigningMessage(method: string, params: readonly unknown[] | undefined, account: string): string | undefined {
  const [first, second] = params ?? [];
  const signer = account.toLowerCase();
  const accountFirst = typeof first === 'string' && first.toLowerCase() === signer;
  if (!accountFirst && second !== undefined && (typeof second !== 'string' || second.toLowerCase() !== signer)) return undefined;

  const message = accountFirst ? second : first;

  if (typeof message === 'string') return message;
  if (message && typeof message === 'object' && isSignTypedData(method)) return JSON.stringify(message);
  return undefined;
}

/**
 * Decodes readable personal signatures for display without changing what the signer receives.
 */
export function getDisplayMessage(method: string, message: string): string {
  if (method !== PERSONAL_SIGN) return message;

  try {
    const payload = getPersonalSignPayload(message);
    return typeof payload === 'string' ? payload : toUtf8String(payload);
  } catch {
    return message;
  }
}

/**
 * Builds the preview from the fields used by the signer. An input alias must
 * agree with data: the signer does not use input as a substitute for calldata.
 */
export function getSimulationTransaction(
  transaction: Record<string, unknown> | undefined,
  address: string,
  chainId: number
): SimulationTransaction {
  if (!transaction || !isAddress(address, { strict: false })) throw new Error('Missing transaction or signing address');

  const { from, to, input } = transaction;
  const data = transaction.data === '' ? '0x' : (transaction.data ?? '0x');
  const value = transaction.value ?? 0;

  if (from != null && (typeof from !== 'string' || from.toLowerCase() !== address.toLowerCase())) {
    throw new Error('Transaction sender does not match the signing account');
  }
  if (to != null && (typeof to !== 'string' || !isAddress(to, { strict: false }))) throw new Error('Invalid simulation recipient');
  if (!isHex(data) || data.length % 2 !== 0 || (input != null && (!isHex(input) || input.toLowerCase() !== data.toLowerCase()))) {
    throw new Error('Cannot establish the calldata that will be signed');
  }
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'bigint') throw new Error('Invalid simulation value');

  return { chainId, from: address, to, data, value: BigInt(value) };
}

/**
 * A direct ERC-20 transfer records its token recipient rather than the contract as its destination.
 */
export function getTransferRecipient(data: string): Address | undefined {
  if (!isHex(data) || data === '0x') return undefined;
  try {
    const call = decodeFunctionData({ abi: erc20Abi, data });
    return call.functionName === 'transfer' ? call.args[0] : undefined;
  } catch {
    return undefined;
  }
}
