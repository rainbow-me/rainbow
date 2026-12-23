import { getIcapAddress } from '@ethersproject/address';
import { encodeFunctionData, erc20Abi, getAddress, zeroAddress } from 'viem';
import { expect, it } from 'vitest';

import { isSigningMethod, PERSONAL_SIGN, SEND_TRANSACTION } from './requestMethods';
import {
  getDisplayMessage,
  getSigningMessage,
  getSimulationTransaction,
  getTransferRecipient,
  isHexAddress,
  isValidSigningRequest,
  isValidTransactionRecipient,
} from './requestPayload';

const account = '0x1111111111111111111111111111111111111111';
const nonHexAccount = getIcapAddress(account);
const typedDataObject = {
  domain: { name: 'Example', chainId: 1 },
  primaryType: 'Mail',
  types: { EIP712Domain: [{ name: 'name', type: 'string' }], Mail: [{ name: 'contents', type: 'string' }] },
  message: { contents: 'hello' },
};
const typedData = JSON.stringify(typedDataObject);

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
    const lettered = getAddress('0xabcdefabcdefabcdefabcdefabcdefabcdefabcd');
    expect(lettered.toLowerCase()).not.toBe(lettered);
    expect(isValidSigningRequest(method, [lettered.toLowerCase(), typedData], lettered)).toBe(true);
  }
});

it('accepts only messages paired with a hex signing account', () => {
  expect(isValidSigningRequest(PERSONAL_SIGN, ['0x6869', account], account)).toBe(true);
  expect(isValidSigningRequest(PERSONAL_SIGN, ['0x6869', nonHexAccount], account)).toBe(false);
  expect(isValidSigningRequest(PERSONAL_SIGN, ['0x6869'], account)).toBe(true);
  expect(isValidSigningRequest(PERSONAL_SIGN, [], account)).toBe(false);
  expect(isValidSigningRequest('eth_sign', ['0x6869', account], account)).toBe(false);
  // Dapps control params: anything but an array is refused, never iterated.
  expect(isValidSigningRequest(PERSONAL_SIGN, { 0: '0x6869', 1: account }, account)).toBe(false);
  expect(isValidSigningRequest(PERSONAL_SIGN, 'a', account)).toBe(false);
  expect(isValidSigningRequest(SEND_TRANSACTION, { 0: { to: zeroAddress } }, account)).toBe(false);
});

it('accepts 0x addresses only in the forms the signer takes as is', () => {
  const checksummed = getAddress('0xabcdefabcdefabcdefabcdefabcdefabcdefabcd');
  const last = checksummed[41];
  const badChecksum = `${checksummed.slice(0, 41)}${last === last.toLowerCase() ? last.toUpperCase() : last.toLowerCase()}`;
  expect(isHexAddress(checksummed)).toBe(true);
  expect(isHexAddress(checksummed.toLowerCase())).toBe(true);
  expect(isHexAddress(`0x${checksummed.slice(2).toUpperCase()}`)).toBe(true);
  expect(isHexAddress(badChecksum)).toBe(false);
  expect(isHexAddress(checksummed.slice(2))).toBe(false);
  expect(isHexAddress(`0X${checksummed.slice(2)}`)).toBe(false);
  expect(isHexAddress(nonHexAccount)).toBe(false);
  expect(isHexAddress(['0x'])).toBe(false);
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

  expect(send({ from: account, to: [zeroAddress] })).toBe(false);
  expect(isValidTransactionRecipient(null)).toBe(true);
  expect(isValidTransactionRecipient(nonHexAccount)).toBe(false);
  expect(() => getSimulationTransaction({ to: nonHexAccount }, account, 1)).toThrow();
});

it('refuses transactions the sheet cannot show as they would be signed', () => {
  const send = (transaction: unknown) => isValidSigningRequest(SEND_TRANSACTION, [transaction], account);
  const transfer = '0xa9059cbb';

  expect(send({ from: account, to: zeroAddress, data: transfer, value: '0x0' })).toBe(true);
  expect(send({ to: zeroAddress, value: '1000' })).toBe(true);
  expect(send({ to: zeroAddress, value: 0, data: '' })).toBe(true);
  expect(send({ to: zeroAddress, data: transfer, input: transfer })).toBe(true);

  // Calldata the preview cannot read, but the signer would still sign.
  expect(send({ to: zeroAddress, data: [0xa9, 0x05, 0x9c, 0xbb] })).toBe(false);
  expect(send({ to: zeroAddress, data: '0xa9059cb' })).toBe(false);
  // The signer ignores input, so an input-only call would be sent without its calldata.
  expect(send({ to: zeroAddress, input: transfer })).toBe(false);
  expect(send({ to: zeroAddress, data: transfer, input: '0xcc' })).toBe(false);
  // The sender must be the signing account, in a form the signer takes as is.
  expect(send({ from: zeroAddress, to: zeroAddress })).toBe(false);
  expect(send({ from: nonHexAccount, to: zeroAddress })).toBe(false);
  expect(send({ from: 'vitalik.eth', to: zeroAddress })).toBe(false);
  // Values the signer cannot read the same way.
  for (const value of ['1.5', '-1', 'abc', '', '0x', 1.5, -1, Number.MAX_SAFE_INTEGER, {}]) {
    expect(send({ to: zeroAddress, value })).toBe(false);
  }
  expect(isValidSigningRequest('eth_signTransaction', [{ from: nonHexAccount, to: zeroAddress }], account)).toBe(false);
  expect(getSimulationTransaction({ to: zeroAddress, value: '0x10' }, account, 1).value).toBe(16n);
  expect(send({ to: zeroAddress, value: Number.MAX_SAFE_INTEGER - 1 })).toBe(true);
});

it('refuses typed data the signer cannot sign', () => {
  const method = 'eth_signTypedData_v4';
  expect(isValidSigningRequest(method, [account, typedData], account)).toBe(true);
  expect(isValidSigningRequest(method, [account, typedDataObject], account)).toBe(true);
  const unsignable = [
    'not json',
    '[]',
    'null',
    '1',
    '"text"',
    // Legacy array form: the signer receives it as a string and cannot sign it.
    JSON.stringify([{ type: 'string', name: 'Message', value: 'Hi' }]),
    JSON.stringify({ primaryType: 'Permit' }),
    JSON.stringify({ ...typedDataObject, primaryType: 'Permit' }),
    // A struct with no fields signs nothing of a non-empty message, which the sheet would still show.
    JSON.stringify({ ...typedDataObject, types: { ...typedDataObject.types, Mail: [] } }),
    JSON.stringify({ ...typedDataObject, types: [typedDataObject.types.Mail], primaryType: '0' }),
    JSON.stringify({ ...typedDataObject, message: ['hello'] }),
    JSON.stringify({ ...typedDataObject, message: 'hello' }),
    // Fields the signer needs but cannot find or encode, at the top level or in a nested struct.
    JSON.stringify({ ...typedDataObject, message: {} }),
    JSON.stringify({ ...typedDataObject, message: { other: 'hello' } }),
    JSON.stringify({
      ...typedDataObject,
      types: { ...typedDataObject.types, Mail: [{ name: 'from', type: 'Person' }], Person: [{ name: 'name', type: 'string' }] },
      message: { from: {} },
    }),
    JSON.stringify({
      ...typedDataObject,
      types: { ...typedDataObject.types, Mail: [{ name: 'amount', type: 'uint256' }] },
      message: { amount: 'abc' },
    }),
  ];
  for (const message of unsignable) {
    expect(isValidSigningRequest(method, [account, message], account)).toBe(false);
  }
});

it('accepts Permit2 permits, with a nested struct and with an array of structs', () => {
  const details = { token: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', amount: '1000000', expiration: '1800000000', nonce: '0' };
  const permit = (primaryType: string, detailsType: string, permitDetails: unknown) => ({
    domain: { name: 'Permit2', chainId: '1', verifyingContract: '0x000000000022D473030F116dDEE9F6B43aC78BA3' },
    primaryType,
    types: {
      EIP712Domain: [
        { name: 'name', type: 'string' },
        { name: 'chainId', type: 'uint256' },
        { name: 'verifyingContract', type: 'address' },
      ],
      [primaryType]: [
        { name: 'details', type: detailsType },
        { name: 'spender', type: 'address' },
        { name: 'sigDeadline', type: 'uint256' },
      ],
      PermitDetails: [
        { name: 'token', type: 'address' },
        { name: 'amount', type: 'uint160' },
        { name: 'expiration', type: 'uint48' },
        { name: 'nonce', type: 'uint48' },
      ],
    },
    message: { details: permitDetails, spender: '0x66a9893cC07D91D95644AEDD05D03f95e1dBA8Af', sigDeadline: '1800000000' },
  });

  for (const request of [permit('PermitSingle', 'PermitDetails', details), permit('PermitBatch', 'PermitDetails[]', [details, details])]) {
    expect(isValidSigningRequest('eth_signTypedData_v4', [account, JSON.stringify(request)], account)).toBe(true);
  }
});

it.each([
  ['valid fields', {}, true],
  ['string boolean', { urgent: 'false' }, false],
  ['short domain address', { verifyingContract: '0x1234' }, false],
  ['non-hex recipient address', { wallet: 'example.eth' }, false],
  ['numeric boolean in an array', { notifications: [true, 0] }, false],
] as const)('checks typed message and domain fields: %s', (_, overrides, expected) => {
  const recipient = { wallet: account, notifications: [true, false], delegate: null };
  const { urgent, verifyingContract, wallet, notifications } = {
    urgent: false,
    verifyingContract: zeroAddress,
    ...recipient,
    ...overrides,
  };
  const mail = {
    primaryType: 'Mail',
    domain: { verifyingContract },
    types: {
      EIP712Domain: [{ name: 'verifyingContract', type: 'address' }],
      Mail: [
        { name: 'urgent', type: 'bool' },
        { name: 'recipients', type: 'Recipient[]' },
      ],
      Recipient: [
        { name: 'wallet', type: 'address' },
        { name: 'notifications', type: 'bool[2]' },
        { name: 'delegate', type: 'Recipient' },
      ],
    },
    message: { urgent, recipients: [recipient, { wallet, notifications }] },
  };

  expect(isValidSigningRequest('eth_signTypedData_v4', [account, mail], account)).toBe(expected);
});

it('accepts a domain-only request without repeating domain fields in the message', () => {
  const request = {
    primaryType: 'EIP712Domain',
    types: { EIP712Domain: [{ name: 'verifyingContract', type: 'address' }] },
    domain: { verifyingContract: account },
    message: {},
  };
  expect(isValidSigningRequest('eth_signTypedData_v4', [account, request], account)).toBe(true);
});

it('accepts a struct with no fields and an empty message', () => {
  const ping = { primaryType: 'Ping', types: { EIP712Domain: [], Ping: [] }, domain: {}, message: {} };
  expect(isValidSigningRequest('eth_signTypedData_v4', [account, JSON.stringify(ping)], account)).toBe(true);
});

it('accepts only transaction types the signer can serialise', () => {
  const send = (type: unknown) => isValidSigningRequest(SEND_TRANSACTION, [{ to: zeroAddress, type }], account);
  for (const type of [undefined, null, '', '0x0', '0x1', '0x2', '0x02', '0X2', '2', 2]) {
    expect(send(type)).toBe(true);
  }
  for (const type of ['bad', '0x', '1e0', '0x3', '0x4', '0x7e']) {
    expect(send(type)).toBe(false);
  }
});

it('refuses an uppercase 0X value, which the signer cannot serialise', () => {
  expect(isValidSigningRequest(SEND_TRANSACTION, [{ to: zeroAddress, value: '0X10' }], account)).toBe(false);
});
