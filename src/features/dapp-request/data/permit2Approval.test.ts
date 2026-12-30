import { describe, expect, it } from 'vitest';

import { readPermit2Approval } from './permit2Approval';

const types = {
  EIP712Domain: [
    { name: 'name', type: 'string' },
    { name: 'chainId', type: 'uint256' },
    { name: 'verifyingContract', type: 'address' },
  ],
  PermitSingle: [
    { name: 'details', type: 'PermitDetails' },
    { name: 'spender', type: 'address' },
    { name: 'sigDeadline', type: 'uint256' },
  ],
  PermitDetails: [
    { name: 'token', type: 'address' },
    { name: 'amount', type: 'uint160' },
    { name: 'expiration', type: 'uint48' },
    { name: 'nonce', type: 'uint48' },
  ],
};
const token = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const spender = '0x0000000000000000000000000000000000000011';
const domain = { name: 'Permit2', chainId: 1, verifyingContract: '0x000000000022D473030F116dDEE9F6B43aC78BA3' };
const now = Math.floor(Date.now() / 1000);
const details = { token, amount: '1461501637330902918203684832716283019655932542975', expiration: now + 604800, nonce: 1 };
const message = { details, spender, sigDeadline: now + 1200 };
const permit = { domain, types, primaryType: 'PermitSingle', message };

describe('signed Permit2 allowances', () => {
  it('reads the exact cap and spending expiry, not the submission deadline', () => {
    expect(readPermit2Approval(JSON.stringify(permit), 1)).toMatchObject({
      spender,
      details: { token, amount: 2n ** 160n - 1n, expiration: details.expiration },
    });
  });

  it('requires the signed contract, chain and full allowance type', () => {
    expect(readPermit2Approval(JSON.stringify(permit), 10)).toBeUndefined();
    expect(readPermit2Approval(JSON.stringify({ ...permit, domain: { ...domain, verifyingContract: spender } }), 1)).toBeUndefined();
    expect(readPermit2Approval(JSON.stringify({ ...permit, types: { ...types, address: [] } }), 1)).toBeUndefined();
    const unsignedSpender = { ...types, PermitSingle: types.PermitSingle.filter(field => field.name !== 'spender') };
    expect(readPermit2Approval(JSON.stringify({ ...permit, types: unsignedSpender }), 1)).toBeUndefined();
  });

  it('accepts a zero-cap revocation even without a future spending window', () => {
    const expired = { ...details, expiration: 0 };
    const read = (amount: string) =>
      readPermit2Approval(JSON.stringify({ ...permit, message: { ...message, details: { ...expired, amount } } }), 1);
    expect(read('1')).toBeUndefined();
    expect(read('0')?.details.amount).toBe(0n);
  });

  it('does not describe a rounded amount or an expired signature as a grant', () => {
    const rounded = { ...details, amount: Number(details.amount) };
    expect(readPermit2Approval(JSON.stringify({ ...permit, message: { ...message, details: rounded } }), 1)).toBeUndefined();
    expect(readPermit2Approval(JSON.stringify({ ...permit, message: { ...message, sigDeadline: now - 1 } }), 1)).toBeUndefined();
  });
});
