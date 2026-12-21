import { getIcapAddress } from '@ethersproject/address';
import { expect, it } from 'vitest';

import { RPCMethod, type RPCPayload } from '../types';
import { parseRPCParams } from './rpcParams';

const account = '0x1111111111111111111111111111111111111111';
const nonHexAccount = getIcapAddress(account);
const typedData = JSON.stringify({ primaryType: 'Permit' });

// Dapps control these params, so the tests send shapes the declared types rule out.
const parse = (method: RPCMethod, params: unknown[]) => parseRPCParams({ method, params } as RPCPayload);

it('only accepts 0x hex addresses', () => {
  for (const method of [RPCMethod.SignTypedData, RPCMethod.SignTypedDataV4]) {
    expect(parse(method, [nonHexAccount, typedData])).toEqual({});
    expect(parse(method, [account, typedData])).toEqual({ address: account, message: { primaryType: 'Permit' } });
  }
  expect(parse(RPCMethod.PersonalSign, ['0x6869', nonHexAccount])).toEqual({});
  expect(parse(RPCMethod.SendTransaction, [{ from: nonHexAccount }])).toEqual({});
});

it('returns an empty result for malformed params instead of throwing', () => {
  expect(parse(RPCMethod.SignTypedDataV4, [account, 'not json'])).toEqual({});
  expect(parse(RPCMethod.SendTransaction, [])).toEqual({});
  expect(parse(RPCMethod.PersonalSign, ['0x6869', account])).toEqual({ address: account, message: 'hi' });
});
