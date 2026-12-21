import { getIcapAddress } from '@ethersproject/address';
import { encodeFunctionData, erc20Abi, zeroAddress } from 'viem';
import { expect, it } from 'vitest';

import { isSigningMethod, PERSONAL_SIGN, SEND_TRANSACTION } from './requestMethods';
import {
  getDisplayMessage,
  getSigningMessage,
  getSimulationTransaction,
  getTransferRecipient,
  isValidSigningRequest,
  isValidTransactionRecipient,
} from './requestPayload';

const account = '0x1111111111111111111111111111111111111111';
const nonHexAccount = getIcapAddress(account);
const typedData = JSON.stringify({ primaryType: 'Permit' });

it('previews the same personal message the wallet signs, even when it looks like an address', () => {
  const addressLike = '0xabCDEFabcdefABcdefabCDEfabCdefabCDEFAbcd';
  for (const bytes of ['0x6869', addressLike]) {
    const message = getSigningMessage(PERSONAL_SIGN, [bytes, zeroAddress], zeroAddress);
    expect(message).toBe(bytes);
  }
  expect(getSigningMessage(PERSONAL_SIGN, ['0x6869', addressLike], zeroAddress)).toBeUndefined();
  expect(getDisplayMessage(PERSONAL_SIGN, '0x6869')).toBe('hi');
  expect(getDisplayMessage(PERSONAL_SIGN, '6869')).toBe('hi');
  expect(getDisplayMessage(PERSONAL_SIGN, addressLike)).toBe(addressLike);
});

it('accepts either typed-data parameter order without treating unsupported legacy methods as transactions', () => {
  const method = 'eth_signTypedData_v4';
  expect(isSigningMethod(method)).toBe(true);
  expect(getSigningMessage(method, [zeroAddress, '{}'], zeroAddress)).toBe('{}');
  expect(getSigningMessage(method, [{}, zeroAddress], zeroAddress)).toBe('{}');
  expect(isSigningMethod('eth_signTypedData_v1')).toBe(false);
  expect(isSigningMethod('eth_signTypedData_v3')).toBe(false);
});

it('previews the calldata used by the signer, never an input-only or conflicting call', () => {
  const data = '0xaabb';
  const preview = (transaction?: Record<string, unknown>) => getSimulationTransaction(transaction, zeroAddress, 1);

  expect(preview({ to: zeroAddress }).data).toBe('0x');
  expect(preview({ data: null, value: null })).toMatchObject({ data: '0x', value: 0n });
  expect(preview({ data, input: '0xAABB' }).data).toBe(data);
  expect(() => preview()).toThrow();
  expect(() => preview({ input: data })).toThrow();
  expect(() => preview({ data, input: '0xcc' })).toThrow();
});

it('records the recipient of a direct transfer, not the spender in an approval with the same arguments', () => {
  const recipient = '0x0000000000000000000000000000000000000001';
  const args = [recipient, 3n] as const;
  expect(getTransferRecipient(encodeFunctionData({ abi: erc20Abi, functionName: 'transfer', args }))).toBe(recipient);
  expect(getTransferRecipient(encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args }))).toBeUndefined();
});

it('only pairs typed data with a 0x hex signing account', () => {
  for (const method of ['eth_signTypedData', 'eth_signTypedData_v4']) {
    for (const params of [
      [nonHexAccount, typedData],
      [typedData, nonHexAccount],
    ]) {
      expect(getSigningMessage(method, params, account)).toBeUndefined();
      expect(isValidSigningRequest(method, params, account)).toBe(false);
    }
    expect(isValidSigningRequest(method, [nonHexAccount, typedData], nonHexAccount)).toBe(false);
    expect(isValidSigningRequest(method, [account, typedData], account)).toBe(true);
    expect(isValidSigningRequest(method, [account.toUpperCase().replace('0X', '0x'), typedData], account)).toBe(true);
  }
});

it('accepts only messages paired with a hex signing account', () => {
  expect(isValidSigningRequest(PERSONAL_SIGN, ['0x6869', account], account)).toBe(true);
  expect(isValidSigningRequest(PERSONAL_SIGN, ['0x6869', nonHexAccount], account)).toBe(false);
  expect(isValidSigningRequest(PERSONAL_SIGN, ['0x6869'], account)).toBe(true);
  expect(isValidSigningRequest(PERSONAL_SIGN, [], account)).toBe(false);
  expect(isValidSigningRequest('eth_sign', ['0x6869', account], account)).toBe(false);
});

it('requires a 0x hex transaction recipient', () => {
  const send = (transaction: unknown) => isValidSigningRequest(SEND_TRANSACTION, [transaction], account);

  expect(send({ from: account, to: zeroAddress, value: '0x1' })).toBe(true);
  expect(send({ from: account, data: '0x6080' })).toBe(true);
  expect(send({ from: account, to: nonHexAccount })).toBe(false);
  expect(send({ from: account, to: 'vitalik.eth' })).toBe(false);
  expect(send({ from: account, to: '' })).toBe(false);
  expect(send(undefined)).toBe(false);
  expect(send([zeroAddress])).toBe(false);
  expect(isValidSigningRequest('eth_signTransaction', [{ to: nonHexAccount }], account)).toBe(false);

  expect(isValidTransactionRecipient(null)).toBe(true);
  expect(isValidTransactionRecipient(nonHexAccount)).toBe(false);
  expect(() => getSimulationTransaction({ to: nonHexAccount }, account, 1)).toThrow();
});
