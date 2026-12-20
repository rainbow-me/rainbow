import { encodeAbiParameters, encodeFunctionData, erc20Abi, erc721Abi, erc1155Abi, maxUint256, pad, parseEther, zeroAddress } from 'viem';
import { describe, expect, it } from 'vitest';

import { approve, effects, event, nativeAsset, peer, spender, token, transaction, wallet, word } from '../__fixtures__/walletActivity';
import type { Amount } from '../types';
import { collectWalletActivity, getDiscoveredAssets } from './transactionLogs';

const native = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
const protocol = '0xfffffffffffffffffffffffffffffffffffffffe';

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

    expect(await effects(logs)).toEqual([{ action: 'send', asset: { kind: 'native', label: 'COIN' }, quantity: tokenUnits('7') }]);
  });

  it('uses protocol transfers instead of adding them to the native trace', () => {
    const eth = { symbol: 'ETH', decimals: 18 };
    const send = event(protocol, transfer, [wallet, peer], word(2n));
    const refund = event(protocol, transfer, [peer, wallet], word(1n));
    const tracedSend = event(native, transfer, [wallet, peer], word(2n));

    expect(collectWalletActivity([send, tracedSend, refund], transaction, eth).native).toBe(-1n);
    expect(collectWalletActivity([tracedSend, refund, send, refund], transaction, eth).native).toBe(0n);
  });

  it('counts the native balance once and keeps its ERC-20 allowance in contract units', async () => {
    const contract = nativeAsset.erc20Address;
    const logs = [
      event(protocol, transfer, [wallet, peer], word(10n ** 12n)),
      event(contract, transfer, [wallet, peer], word(1n)),
      event(contract, approval, [wallet, spender], word(1n)),
    ];
    const state = { [contract]: { before: { [allowance]: 0n }, after: { ...symbolResult, [decimals]: 6n, [allowance]: 1n } } };

    expect(await effects(logs, state)).toEqual([
      { action: 'send', asset: { kind: 'native', label: 'COIN' }, quantity: tokenUnits('0.000001') },
      { action: 'approve', asset: { kind: 'token', address: contract, label: 'TOK' }, spender, quantity: tokenUnits('0.000001') },
    ]);
  });

  it('does not use a partial native trace to measure a transfer through the ERC-20 interface', () => {
    const contract = nativeAsset.erc20Address;
    const trace = event(native, transfer, [wallet, peer], word(2n));
    const moved = event(contract, transfer, [wallet, peer], word(1n));
    const self = event(contract, transfer, [wallet, wallet], word(1n));

    expect(collectWalletActivity([trace, moved], transaction, nativeAsset).native).toBeNull();
    expect(collectWalletActivity([moved, trace], transaction, nativeAsset).native).toBeNull();
    expect(collectWalletActivity([trace, self], transaction, nativeAsset).native).toBe(-2n);
  });

  it('nets an NFT round trip and clears only approvals made before the transfer', async () => {
    const grant = event(token, approval, [wallet, spender, 42n]);
    const outbound = event(token, transfer, [wallet, peer, 42n]);
    const inbound = event(token, transfer, [peer, wallet, 42n]);
    const roundTrip = [outbound, inbound];

    expect(await effects([outbound], { [token]: { after: symbolResult } })).toEqual([
      { action: 'send', asset: nft42, quantity: tokenUnits('1') },
    ]);
    expect(await effects([grant, ...roundTrip])).toEqual([]);

    const before = { [approvedFor42]: pad(peer) };
    const after = { ...symbolResult, [approvedFor42]: pad(spender) };
    const approvalEffect = { action: 'approve', asset: nft42, spender, quantity: tokenUnits('1') };

    expect(await effects([...roundTrip, grant], { [token]: { before, after } })).toEqual([approvalEffect]);
    expect(await effects([inbound, grant], { [token]: { after } })).toEqual([
      { action: 'receive', asset: nft42, quantity: tokenUnits('1') },
      approvalEffect,
    ]);
  });
});

describe('measured balances', () => {
  it('uses the exact state delta, not the amount claimed by the transfer', async () => {
    const logs = [event(token, transfer, [peer, wallet], word(100n))];
    const initial = 2n ** 60n;
    const before = { [balance]: initial };

    expect(await effects(logs, { [token]: { before, after: { ...metadata, [balance]: initial + 7n } } })).toEqual([
      { action: 'receive', asset: tokenAsset, quantity: tokenUnits('7') },
    ]);
    expect(await effects(logs, { [token]: { before, after: { ...metadata, [balance]: initial } } })).toEqual([]);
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
      [token]: {
        before: { [edition(4n)]: 12n, [edition(9n)]: 5n },
        after: { ...symbolResult, [edition(4n)]: 10n, [edition(9n)]: 8n },
      },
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
    const state = { [token]: { before: { [allowance]: before }, after: { ...metadata, [allowance]: after } } };
    const changes = await effects([grant], state, [approve(after)]);

    expect(changes).toEqual(change ? [{ asset: tokenAsset, spender, ...change }] : []);
  });

  it('distinguishes spending an allowance from revoking it alongside a transfer', async () => {
    const cleared = event(token, approval, [wallet, spender], word(0n));
    const sent = event(token, transfer, [wallet, peer], word(5n));
    const logs = [cleared, sent];

    const state = {
      [token]: {
        before: { [balance]: 5n, [allowance]: 5n },
        after: { ...metadata, [balance]: 0n, [allowance]: 0n },
      },
    };
    const send = { action: 'send', asset: tokenAsset, quantity: tokenUnits('5') };

    expect(await effects(logs, state)).toEqual([send]);
    expect(await effects(logs, state, [approve(0n)])).toEqual([send, { action: 'revoke', asset: tokenAsset, spender }]);

    const renewed = event(token, approval, [wallet, spender], word(5n));
    const reset = [approve(0n), approve(5n)];
    expect(await effects([cleared, renewed, ...logs], state, reset)).toEqual([send]);
  });

  it('distinguishes a cleared token approval from authority over the whole collection', async () => {
    const operator = encodeFunctionData({ abi: erc721Abi, functionName: 'isApprovedForAll', args: [wallet, spender] });
    const logs = [
      event(token, approval, [wallet, peer, 42n]),
      event(token, 'ApprovalForAll(address,address,bool)', [wallet, spender], word(1n)),
    ];

    const discovered = getDiscoveredAssets(collectWalletActivity(logs, transaction, nativeAsset));
    expect(discovered.collections).toEqual([token]);
    expect(discovered.nfts).toEqual([{ address: token, tokenId: '42' }]);

    const before = { [approvedFor42]: pad(peer), [operator]: 0n };
    const after = { ...symbolResult, [approvedFor42]: pad(zeroAddress), [operator]: 1n };
    const changes = await effects(logs, { [token]: { before, after } });

    expect(await effects(logs, { [token]: { before: after, after } })).toEqual([]);
    expect(changes).to.have.deep.members([
      { action: 'revoke', asset: nft42, spender: null },
      { action: 'approve', asset: { kind: 'collection', address: token, label: 'TOK' }, spender, quantity: 'all' },
    ]);
  });
});

describe('missing evidence', () => {
  it('distinguishes a new collection from an unreadable token approval', async () => {
    const grant = event(token, approval, [wallet, spender, 42n]);
    const after = { ...symbolResult, [approvedFor42]: pad(spender) };
    const read = (initial: 'absent' | 'revert') => effects([grant], { [token]: { before: { [approvedFor42]: initial }, after } });

    expect(await read('absent')).toEqual([{ action: 'approve', asset: nft42, spender, quantity: tokenUnits('1') }]);
    expect(await read('revert')).toEqual([{ action: 'unavailable', subject: 'approval', asset: nft42, spender: null }]);
  });

  it.each([
    { phase: 'before', before: 'revert', after: 5n },
    { phase: 'after', before: 5n, after: 'revert' },
  ] as const)('reports unavailable when the $phase getter fails on an existing contract', async ({ before, after }) => {
    const logs = [event(token, transfer, [wallet, peer], word(5n)), event(token, approval, [wallet, spender], word(0n))];
    const changes = await effects(logs, {
      [token]: {
        before: { [balance]: before, [allowance]: before },
        after: { ...metadata, [balance]: after, [allowance]: after },
      },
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
      [token]: {
        before: { [balance]: 'absent' },
        after: { [balance]: minted, [symbol]: 'revert', [decimals]: 'revert' },
      },
    });

    expect(changes).toEqual([
      { action: 'receive', asset: { kind: 'token', address: token, label: token }, quantity: { value: String(minted), unit: 'base' } },
    ]);
  });
});

function tokenUnits(value: string): Amount {
  return { value, unit: 'token' };
}
