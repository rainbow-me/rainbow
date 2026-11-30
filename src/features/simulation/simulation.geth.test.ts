import * as TransactionRequest from 'ox/TransactionRequest';
import { createPublicClient, encodeDeployData, getContractAddress, http, parseAbi, toFunctionSelector } from 'viem';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { constructorMintBytecode } from './__fixtures__/constructorMintBytecode';
import * as contractReader from './internal/contractReader';
import { contractReaderBytecode } from './internal/contractReaderBytecode';
import { simulateTransaction } from './simulation';
import type { SimulationTransaction } from './types';

const rpcUrl = process.env.SIMULATION_GETH_RPC_URL ?? '';
const wallet = '0x0000000000000000000000000000000000000011';
const nativeCurrency = { symbol: 'ETH', decimals: 18 };
const fetchFromNode = globalThis.fetch;

const constructor = { abi: parseAbi(['constructor(bool refuse)']), bytecode: constructorMintBytecode } as const;
const mint = { from: wallet, data: encodeDeployData({ ...constructor, args: [false] }) } satisfies SimulationTransaction;
const refusedMint = { ...mint, data: encodeDeployData({ ...constructor, args: [true] }) };

describe.skipIf(!rpcUrl)('simulation on a fork-free Geth', () => {
  afterEach(() => vi.restoreAllMocks());

  it('creates the token at the sender’s original nonce and measures it at the pinned parent', async () => {
    const client = createPublicClient({ transport: http(rpcUrl) });
    const parent = await client.getBlock();
    const address = getContractAddress({ from: wallet, nonce: 0n }).toLowerCase();

    const requests: unknown[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const request = new Request(input, init);
      requests.push(await request.clone().json());
      return fetchFromNode(request);
    });

    const result = await simulateTransaction({ transaction: mint, rpcUrl, nativeCurrency });

    expect(result).toMatchObject({
      status: 'success',
      blockHash: parent.hash,
      effects: [{ action: 'receive', asset: { kind: 'token', address, label: address }, quantity: { value: '7', unit: 'base' } }],
    });

    const original = TransactionRequest.toRpc(mint);
    const reader = expect.objectContaining({ from: wallet, data: expect.stringContaining(contractReaderBytecode) });
    const pinnedSimulation = (calls: unknown[], traceTransfers = false) =>
      expect.objectContaining({
        method: 'eth_simulateV1',
        params: [expect.objectContaining({ blockStateCalls: [{ calls }], traceTransfers }), parent.hash],
      });

    expect(requests).toHaveLength(4);
    expect(requests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ method: 'eth_getBlockByNumber', params: ['latest', false] }),
        pinnedSimulation([original], true),
        pinnedSimulation([reader]),
        pinnedSimulation([original, reader]),
      ])
    );
  });

  it('returns the constructor’s revert data without effects', async () => {
    const result = await simulateTransaction({ transaction: refusedMint, rpcUrl, nativeCurrency });

    expect(result).toMatchObject({ status: 'reverted', data: toFunctionSelector('MintRefused()') });
    expect(result).not.toHaveProperty('effects');
  });

  it('rejects a revert during measurement instead of reporting it as the original outcome', async () => {
    function failReplay(): void {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const request = new Request(input, init);
        const body = (await request.text()).replaceAll(mint.data, refusedMint.data);
        return fetchFromNode(new Request(request, { body }));
      });
    }

    await expect(simulateTransaction({ transaction: mint, rpcUrl, nativeCurrency, onAssetsDiscovered: failReplay })).rejects.toThrow(
      'Transaction reverted during simulation measurement'
    );
  });

  it('rejects a short reader batch instead of returning partial effects', async () => {
    const createReaderCall = contractReader.createReaderCall;
    vi.spyOn(contractReader, 'createReaderCall').mockImplementationOnce((from, queries) => createReaderCall(from, queries.slice(0, -1)));

    await expect(simulateTransaction({ transaction: mint, rpcUrl, nativeCurrency })).rejects.toThrow('incomplete read batch');
  });
});
