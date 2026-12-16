import { encodeFunctionData, erc20Abi, zeroAddress } from 'viem';
import { expect, it } from 'vitest';

import { isSigningMethod, PERSONAL_SIGN } from './requestMethods';
import { getDisplayMessage, getSigningMessage, getSimulationTransaction, getTransferRecipient } from './requestPayload';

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
