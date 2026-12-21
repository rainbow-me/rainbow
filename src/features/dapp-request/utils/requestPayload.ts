import { toUtf8String } from '@ethersproject/strings';
import { decodeFunctionData, erc20Abi, getAbiItem, isAddress, isHex, size, sliceHex, type Address, type Hex } from 'viem';

import type { SimulationTransaction } from '@/features/simulation/types';
import { getPersonalSignPayload } from '@/features/wallet/core/personalMessage';
import { isRecordLike } from '@/types/guards';

import { isMessageMethod, isSigningMethod, isSignTypedData, PERSONAL_SIGN } from './requestMethods';

const ERC20_TRANSFER_ABI = [getAbiItem({ abi: erc20Abi, name: 'transfer' })] as const;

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
 * A recipient must be a hex address: the signer would resolve any other form to an
 * address the sheet never showed. A missing recipient deploys a contract.
 */
export function isValidTransactionRecipient(to: unknown): to is Address | null | undefined {
  return to == null || (typeof to === 'string' && isAddress(to, { strict: false }));
}

/**
 * Checks a dapp request before the signing sheet opens. The account must be a hex address,
 * a message must pair with that account, and a transaction must name a hex recipient.
 */
export function isValidSigningRequest(method: string, params: readonly unknown[] | undefined, account: string): boolean {
  if (!isSigningMethod(method) || !isAddress(account, { strict: false })) return false;
  if (isMessageMethod(method)) return getSigningMessage(method, params, account) !== undefined;

  const transaction = params?.[0];
  return isRecordLike(transaction) && !Array.isArray(transaction) && isValidTransactionRecipient(transaction.to);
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
 * Returns the first four bytes of calldata, or undefined for malformed or shorter inputs.
 */
export function getFunctionSelector(calldata: unknown): Hex | undefined {
  if (!isCalldata(calldata) || size(calldata) < 4) return undefined;
  return sliceHex(calldata, 0, 4);
}

function isCalldata(value: unknown): value is Hex {
  return isHex(value) && value.length % 2 === 0;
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
  if (!isValidTransactionRecipient(to)) throw new Error('Invalid simulation recipient');
  if (!isCalldata(data)) throw new Error('Invalid transaction calldata');
  if (input != null && (!isCalldata(input) || input.toLowerCase() !== data.toLowerCase())) {
    throw new Error('Transaction input does not match data');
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
    return decodeFunctionData({ abi: ERC20_TRANSFER_ABI, data }).args[0];
  } catch {
    return undefined;
  }
}
