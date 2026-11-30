import type { Rpc as Log } from 'ox/Log';
import {
  encodeAbiParameters,
  encodeFunctionData,
  erc20Abi,
  erc721Abi,
  erc1155Abi,
  maxUint256,
  pad,
  parseEther,
  toEventSelector,
  toHex,
  zeroAddress,
  zeroHash,
  type Address,
  type Hex,
} from 'viem';
import { describe, expect, it } from 'vitest';

import type { Amount, Effect } from '../types';
import type { ContractQuery, ContractResult } from './contractReader';
import { collectWalletActivity } from './transactionLogs';
import { readWalletChanges } from './walletChanges';

const wallet = '0x0000000000000000000000000000000000000011';
const peer = '0x0000000000000000000000000000000000000022';
const spender = '0x0000000000000000000000000000000000000033';
const token = '0x0000000000000000000000000000000000000044';
const native = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';

const transfer = 'Transfer(address,address,uint256)';
const approval = 'Approval(address,address,uint256)';
const balance = encodeFunctionData({ abi: erc20Abi, functionName: 'balanceOf', args: [wallet] });
const allowance = encodeFunctionData({ abi: erc20Abi, functionName: 'allowance', args: [wallet, spender] });
const approvedFor42 = encodeFunctionData({ abi: erc721Abi, functionName: 'getApproved', args: [42n] });
const symbol = encodeFunctionData({ abi: erc20Abi, functionName: 'symbol' });
const decimals = encodeFunctionData({ abi: erc20Abi, functionName: 'decimals' });

const symbolResult = { [symbol]: encodeAbiParameters([{ type: 'string' }], ['TOK']) };
const metadata = { ...symbolResult, [decimals]: 0n };
const tokenAsset = { kind: 'token', address: token, label: 'TOK' };
const nft42 = { kind: 'nft', address: token, label: 'TOK #42', tokenId: '42' };

describe('wallet attribution and net movement', () => {
  it('reports only the net native amount sent by the signing wallet', async () => {
    const logs = [
      event(native, transfer, [wallet, peer], word(parseEther('10'))),
      event(native, transfer, [peer, wallet], word(parseEther('3'))),
      event(native, transfer, [wallet, wallet], word(parseEther('8'))),
      event(native, transfer, [peer, spender], word(parseEther('20'))),
      event(token, transfer, [peer, spender], word(100n)),
      event(token, approval, [peer, spender], word(5n)),
    ];

    expect(await effects(logs)).toEqual([{ action: 'send', asset: { kind: 'native', label: 'ETH' }, quantity: tokenUnits('7') }]);
  });

  it('nets an NFT round trip and clears only approvals made before the transfer', async () => {
    const grant = event(token, approval, [wallet, spender, 42n]);
    const outbound = event(token, transfer, [wallet, peer, 42n]);
    const roundTrip = [outbound, event(token, transfer, [peer, wallet, 42n])];

    expect(await effects([outbound], { after: symbolResult })).toEqual([{ action: 'send', asset: nft42, quantity: tokenUnits('1') }]);
    expect(await effects([grant, ...roundTrip])).toEqual([]);
    expect(await effects([...roundTrip, grant], { after: { ...symbolResult, [approvedFor42]: pad(spender) } })).toEqual([
      { action: 'approve', asset: nft42, spender, quantity: tokenUnits('1') },
    ]);
  });
});

describe('measured balances', () => {
  it('uses the exact state delta, not the amount claimed by the transfer', async () => {
    const logs = [event(token, transfer, [peer, wallet], word(100n))];
    const initial = 2n ** 60n;
    const before = { [balance]: initial };

    expect(await effects(logs, { before, after: { ...metadata, [balance]: initial + 7n } })).toEqual([
      { action: 'receive', asset: tokenAsset, quantity: tokenUnits('7') },
    ]);
    expect(await effects(logs, { before, after: { ...metadata, [balance]: initial } })).toEqual([]);
  });

  it('reports one measured change per ERC-1155 ID, even if the batch repeats it', async () => {
    const data = encodeAbiParameters(
      [{ type: 'uint256[]' }, { type: 'uint256[]' }],
      [
        [9n, 4n, 9n],
        [1n, 1n, 1n],
      ]
    );
    const batch = event(token, 'TransferBatch(address,address,address,uint256[],uint256[])', [peer, peer, wallet], data);
    const edition = (id: bigint) => encodeFunctionData({ abi: erc1155Abi, functionName: 'balanceOf', args: [wallet, id] });

    const changes = await effects([batch], {
      before: { [edition(4n)]: 12n, [edition(9n)]: 5n },
      after: { ...symbolResult, [edition(4n)]: 10n, [edition(9n)]: 8n },
    });

    expect(changes).to.have.deep.members([
      { action: 'send', asset: { kind: 'nft', address: token, label: 'TOK #4', tokenId: '4' }, quantity: tokenUnits('2') },
      { action: 'receive', asset: { kind: 'nft', address: token, label: 'TOK #9', tokenId: '9' }, quantity: tokenUnits('3') },
    ]);
  });
});

describe('final spending authority', () => {
  const grant = event(token, approval, [wallet, spender], word(100n));

  it.each([
    { before: 5n, after: 5n, change: null },
    { before: 5n, after: 12n, change: { action: 'approve', quantity: tokenUnits('12') } },
    { before: 12n, after: 5n, change: { action: 'reduceApproval', quantity: tokenUnits('5') } },
    { before: 5n, after: 0n, change: { action: 'revoke' } },
    { before: 0n, after: maxUint256, change: { action: 'approve', quantity: 'unlimited' } },
    { before: 0n, after: maxUint256 - 1n, change: { action: 'approve', quantity: tokenUnits(String(maxUint256 - 1n)) } },
  ])('compares an allowance of $before with its final value $after', async ({ before, after, change }) => {
    const changes = await effects([grant], { before: { [allowance]: before }, after: { ...metadata, [allowance]: after } });

    expect(changes).toEqual(change ? [{ asset: tokenAsset, spender, ...change }] : []);
  });

  it('distinguishes a cleared token approval from authority over the whole collection', async () => {
    const operator = encodeFunctionData({ abi: erc721Abi, functionName: 'isApprovedForAll', args: [wallet, spender] });
    const logs = [
      event(token, approval, [wallet, peer, 42n]),
      event(token, 'ApprovalForAll(address,address,bool)', [wallet, spender], word(1n)),
    ];

    const changes = await effects(logs, { after: { ...symbolResult, [approvedFor42]: pad(zeroAddress), [operator]: 1n } });

    expect(changes).to.have.deep.members([
      { action: 'revoke', asset: nft42, spender: null },
      { action: 'approve', asset: { kind: 'collection', address: token, label: 'TOK' }, spender, quantity: 'all' },
    ]);
  });
});

describe('missing evidence', () => {
  it.each([
    { phase: 'before', before: 'revert', after: 5n },
    { phase: 'after', before: 5n, after: 'revert' },
  ] as const)('reports unavailable when the $phase getter fails on an existing contract', async ({ before, after }) => {
    const logs = [event(token, transfer, [wallet, peer], word(5n)), event(token, approval, [wallet, spender], word(0n))];
    const changes = await effects(logs, {
      before: { [balance]: before, [allowance]: before },
      after: { ...metadata, [balance]: after, [allowance]: after },
    });

    expect(changes).to.have.deep.members([
      { action: 'unavailable', subject: 'balance', asset: tokenAsset },
      { action: 'unavailable', subject: 'approval', asset: tokenAsset, spender },
    ]);
  });

  it('starts a new contract at zero and preserves exact base units without metadata', async () => {
    const minted = 2n ** 60n + 1n;
    const logs = [event(token, transfer, [zeroAddress, wallet], word(minted))];
    const changes = await effects(logs, {
      before: { [balance]: 'absent' },
      after: { [balance]: minted, [symbol]: 'revert', [decimals]: 'revert' },
    });

    expect(changes).toEqual([
      { action: 'receive', asset: { kind: 'token', address: token, label: token }, quantity: { value: String(minted), unit: 'base' } },
    ]);
  });
});

type Getters = Readonly<Record<Hex, bigint | Hex | 'revert' | 'absent'>>;

function effects(logs: Log[], state: { before?: Getters; after?: Getters } = {}): Promise<Effect[]> {
  function read(query: ContractQuery, getters?: Getters): ContractResult {
    const value = query.target === token ? getters?.[query.data] : undefined;
    if (value === undefined) throw new Error(`Unexpected read: ${query.target} ${query.data}`);
    if (value === 'absent') return { exists: false, success: true, data: '0x' };
    if (value === 'revert') return { exists: true, success: false, data: word(0n) };
    return { exists: true, success: true, data: typeof value === 'bigint' ? word(value) : value };
  }

  const activity = collectWalletActivity(logs, wallet);
  return readWalletChanges(activity, wallet, { symbol: 'ETH', decimals: 18 }, async queries => ({
    before: queries.before.map(query => read(query, state.before)),
    after: queries.after.map(query => read(query, state.after)),
  }));
}

function event(address: Address, signature: string, indexed: (Address | bigint)[], data: Hex = '0x'): Log {
  return {
    address,
    data,
    topics: [toEventSelector(signature), ...indexed.map(value => (typeof value === 'bigint' ? word(value) : pad(value)))],
    blockHash: zeroHash,
    blockNumber: '0x1',
    transactionHash: zeroHash,
    transactionIndex: '0x0',
    logIndex: '0x0',
    removed: false,
  };
}

function word(value: bigint): Hex {
  return toHex(value, { size: 32 });
}

function tokenUnits(value: string): Amount {
  return { value, unit: 'token' };
}
