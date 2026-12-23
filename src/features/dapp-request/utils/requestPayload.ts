import { toUtf8String } from '@ethersproject/strings';
import { SignTypedDataVersion, TypedDataUtils } from '@metamask/eth-sig-util';
import { decodeFunctionData, erc20Abi, getAbiItem, hexToNumber, isAddress, isHex, size, sliceHex, type Address, type Hex } from 'viem';

import type { SimulationTransaction } from '@/features/simulation/types';
import { getPersonalSignPayload } from '@/features/wallet/core/personalMessage';
import { isRecordLike } from '@/types/guards';
import { sanitizeTypedData } from '@/utils/signingUtils';

import { isMessageMethod, isSigningMethod, isSignTypedData, PERSONAL_SIGN } from './requestMethods';

const ERC20_TRANSFER_ABI = [getAbiItem({ abi: erc20Abi, name: 'transfer' })] as const;

const HEX_ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const QUANTITY = /^(0x[0-9a-fA-F]+|\d+)$/;

/**
 * A 0x address in a form the signer accepts as is: all lowercase, all uppercase or a valid checksum.
 * Libraries also accept other forms and resolve them, which would sign for an address the sheet never showed.
 */
export function isHexAddress(value: unknown): value is Address {
  if (typeof value !== 'string' || !HEX_ADDRESS.test(value)) return false;
  const digits = value.slice(2);
  return digits === digits.toLowerCase() || digits === digits.toUpperCase() || isAddress(value);
}

/**
 * Selects the message paired with the signing account, even when the message itself
 * looks like an address. Typed data arriving as JSON objects uses the same JSON for display and signing.
 */
export function getSigningMessage(method: string, params: unknown, account: string): string | undefined {
  if (!Array.isArray(params)) return undefined;
  const [first, second] = params;
  const signer = account.toLowerCase();
  const accountFirst = typeof first === 'string' && first.toLowerCase() === signer;
  if (!accountFirst && second !== undefined && (typeof second !== 'string' || second.toLowerCase() !== signer)) return undefined;

  const message = accountFirst ? second : first;

  if (typeof message === 'string') return message;
  if (message && typeof message === 'object' && isSignTypedData(method)) return JSON.stringify(message);
  return undefined;
}

/**
 * A recipient must be a 0x address: the signer would resolve any other form to an
 * address the sheet never showed. A missing recipient deploys a contract.
 */
export function isValidTransactionRecipient(to: unknown): to is Address | null | undefined {
  return to == null || isHexAddress(to);
}

type DappTransaction = { to: Address | null | undefined; data: Hex; value: bigint };

/**
 * Reads a dapp transaction with the rules shared by intake, the preview and the signer, and throws when
 * it cannot be shown as it would be signed. An input alias must agree with data: the signer does not use
 * input as a substitute for calldata.
 */
export function readDappTransaction(transaction: unknown, account: string): DappTransaction {
  if (!isRecordLike(transaction) || Array.isArray(transaction)) throw new Error('Missing transaction');

  const { from, to, input, type } = transaction;
  const data = transaction.data === '' ? '0x' : (transaction.data ?? '0x');
  const value = transaction.value ?? 0;

  if (from != null && (!isHexAddress(from) || from.toLowerCase() !== account.toLowerCase())) {
    throw new Error('Transaction sender does not match the signing account');
  }
  if (!isValidTransactionRecipient(to)) throw new Error('Invalid transaction recipient');
  if (!isCalldata(data)) throw new Error('Invalid transaction calldata');
  if (input != null && (!isCalldata(input) || input.toLowerCase() !== data.toLowerCase())) {
    throw new Error('Transaction input does not match data');
  }
  if (!isQuantity(value)) throw new Error('Invalid transaction value');
  if (!isTransactionType(type)) throw new Error('Unsupported transaction type');

  return { to, data, value: BigInt(value) };
}

/**
 * Checks a dapp request before the signing sheet opens. The account must be a 0x address, a message
 * must not name any other account (one without an account is signed by the session account), and a
 * transaction must follow the rules of readDappTransaction.
 */
export function isValidSigningRequest(method: string, params: unknown, account: string): boolean {
  if (!isSigningMethod(method) || !isHexAddress(account) || !Array.isArray(params)) return false;
  if (isMessageMethod(method)) {
    const message = getSigningMessage(method, params, account);
    return message !== undefined && (!isSignTypedData(method) || isSignableTypedData(message));
  }

  try {
    readDappTransaction(params[0], account);
    return true;
  } catch {
    return false;
  }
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

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return isRecordLike(value) && !Array.isArray(value);
}

// The V4 encoder coerces booleans and addresses, so hashing alone doesn't validate their JSON types.
function hasValidTypedValues(type: string, value: unknown, types: Record<string, unknown>): boolean {
  if (type === 'bool') return typeof value === 'boolean';
  if (type === 'address') return typeof value === 'string' && HEX_ADDRESS.test(value);
  if (type.endsWith(']')) {
    const elementType = type.slice(0, type.lastIndexOf('['));
    return Array.isArray(value) && value.every(item => hasValidTypedValues(elementType, item, types));
  }

  const fields = types[type];
  // V4 permits a null or missing struct, including the end of a recursive type.
  if (!Array.isArray(fields) || value == null) return true;
  if (!isPlainRecord(value)) return false;
  return fields.every(
    field =>
      isPlainRecord(field) &&
      typeof field.name === 'string' &&
      typeof field.type === 'string' &&
      hasValidTypedValues(field.type, value[field.name], types)
  );
}

/**
 * Whether typed data has what the signer reads: a primary type with fields, and a message object
 * the signer can hash once sanitised. A missing or malformed field would only fail after the sheet opens.
 */
function isSignableTypedData(json: string): boolean {
  try {
    const data: unknown = JSON.parse(json);
    if (!isPlainRecord(data) || !isPlainRecord(data.types) || !isPlainRecord(data.message) || typeof data.primaryType !== 'string') {
      return false;
    }
    const fields = data.types[data.primaryType];
    // A struct with no fields signs only an empty message; anything else in it would be shown but not signed.
    if (!Array.isArray(fields) || (fields.length === 0 && Object.keys(data.message).length > 0)) return false;
    if (!hasValidTypedValues('EIP712Domain', data.domain, data.types)) return false;
    const domainOnly = data.primaryType === 'EIP712Domain' && Object.keys(data.message).length === 0;
    if (!domainOnly && !hasValidTypedValues(data.primaryType, data.message, data.types)) return false;
    TypedDataUtils.eip712Hash(sanitizeTypedData(data), SignTypedDataVersion.V4);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads the type as the signer does: an empty string or any value that is not a string is dropped, and
 * a string must read as legacy (0), access list (1) or fee market (2), the types the signer can serialise.
 */
function isTransactionType(value: unknown): boolean {
  if (typeof value !== 'string' || value === '') return true;
  try {
    return hexToNumber(value as Hex) <= 2;
  } catch {
    return false;
  }
}

function isQuantity(value: unknown): value is string | number | bigint {
  if (typeof value === 'bigint') return value >= 0n;
  // ethers refuses numbers from MAX_SAFE_INTEGER up.
  if (typeof value === 'number') return Number.isInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER;
  return typeof value === 'string' && QUANTITY.test(value);
}

/**
 * Builds the preview from the fields used by the signer.
 */
export function getSimulationTransaction(transaction: unknown, address: string, chainId: number): SimulationTransaction {
  if (!isHexAddress(address)) throw new Error('Missing transaction or signing address');
  return { chainId, from: address, ...readDappTransaction(transaction, address) };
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
