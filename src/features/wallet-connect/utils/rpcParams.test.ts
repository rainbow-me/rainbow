import { getIcapAddress } from '@ethersproject/address';
import { getAddress } from 'viem';
import { expect, it } from 'vitest';

import { RPCMethod } from '../types';
import { getSessionRequestAccount } from './rpcParams';

const account = getAddress('0xabcdefabcdefabcdefabcdefabcdefabcdefabcd');
const otherAccount = getAddress('0x2222222222222222222222222222222222222222');
const nonHexAccount = getIcapAddress(account);
const typedData = JSON.stringify({ primaryType: 'Permit' });
const chain = 'eip155:1';
const sessionAccounts = [`${chain}:${account.toLowerCase()}`, `eip155:10:${otherAccount}`];

// Dapps control these params, so the tests send shapes the declared types rule out.
const find = (method: RPCMethod, params: unknown, chainId = chain) => getSessionRequestAccount(method, params, chainId, sessionAccounts);

it('finds the session account in either parameter order and checksums it', () => {
  expect(find(RPCMethod.PersonalSign, ['0x6869', account.toLowerCase()])).toBe(account);
  expect(find(RPCMethod.PersonalSign, [account, '0x6869'])).toBe(account);
  expect(find(RPCMethod.SignTypedDataV4, [account, typedData])).toBe(account);
  expect(find(RPCMethod.SignTypedDataV4, [account, { primaryType: 'Permit' }])).toBe(account);
  expect(find(RPCMethod.SignTypedData, [typedData, account])).toBe(account);
  expect(find(RPCMethod.SendTransaction, [{ from: account, to: otherAccount }])).toBe(account);
});

it('only accepts 0x addresses the session approved on the request chain', () => {
  for (const method of [RPCMethod.SignTypedData, RPCMethod.SignTypedDataV4]) {
    expect(find(method, [nonHexAccount, typedData])).toBeUndefined();
    expect(find(method, [typedData, nonHexAccount])).toBeUndefined();
  }
  expect(find(RPCMethod.PersonalSign, ['0x6869', nonHexAccount])).toBeUndefined();
  expect(find(RPCMethod.PersonalSign, ['0x6869', account.slice(2)])).toBeUndefined();
  expect(find(RPCMethod.SendTransaction, [{ from: nonHexAccount }])).toBeUndefined();
  // Approved, but only on another chain.
  expect(find(RPCMethod.PersonalSign, ['0x6869', otherAccount])).toBeUndefined();
  expect(find(RPCMethod.PersonalSign, ['0x6869', otherAccount], 'eip155:10')).toBe(otherAccount);
  // A mixed-case address with a wrong checksum is not the account.
  const badChecksum = `0x${account.slice(2, 41)}${account[41] === 'd' ? 'D' : 'd'}`;
  expect(find(RPCMethod.PersonalSign, ['0x6869', badChecksum])).toBeUndefined();
});

it('returns undefined for malformed params instead of throwing', () => {
  expect(find(RPCMethod.SendTransaction, [])).toBeUndefined();
  expect(find(RPCMethod.SendTransaction, [account])).toBeUndefined();
  expect(find(RPCMethod.PersonalSign, { 0: '0x6869', 1: account })).toBeUndefined();
  expect(find(RPCMethod.PersonalSign, undefined)).toBeUndefined();
});
