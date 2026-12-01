import { toUtf8String } from '@ethersproject/strings';
import { decodeFunctionData, erc20Abi, isHex, type Address } from 'viem';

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
