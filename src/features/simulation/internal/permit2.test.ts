import { encodeAbiParameters, encodeFunctionData, erc20Abi, maxUint160, parseAbi, type Hex } from 'viem';
import { describe, expect, it } from 'vitest';

import { approve, effects, event, spender, token, wallet, word } from '../__fixtures__/walletActivity';
import type { Effect } from '../types';
import { collectWalletActivity, getDiscoveredAssets, type EventLog } from './transactionLogs';

const ether = { symbol: 'ETH', decimals: 18 };
const hub = '0x000000000022d473030f116ddee9f6b43ac78ba3';
const zkHub = '0x0000000000225e31D15943971F47aD3022F714Fa';
const approval = 'Approval(address,address,address,uint160,uint48)';
const permit = 'Permit(address,address,address,uint160,uint48,uint48)';
const lockdown = 'Lockdown(address,address,address)';
const args = [{ type: 'uint160' }, { type: 'uint48' }, { type: 'uint48' }] as const;
const subject = { via: 'permit2', spender, asset: { kind: 'token', address: token, label: token } };

type Terms = readonly [bigint, number];

const allowance = encodeFunctionData({
  abi: parseAbi(['function allowance(address,address,address) view returns (uint160,uint48,uint48)']),
  args: [wallet, token, spender],
});

const approveData = encodeAbiParameters([{ type: 'uint160' }, { type: 'uint48' }], [75n, 999]);
const grant = event(hub, approval, [wallet, token, spender], approveData);
const symbol = encodeFunctionData({ abi: erc20Abi, functionName: 'symbol' });
const decimals = encodeFunctionData({ abi: erc20Abi, functionName: 'decimals' });

describe('Permit2 permission slots', () => {
  it('discovers the token only for the signing owner at the candidate address', () => {
    const events: EventLog[] = [
      { ...grant, address: zkHub },
      event(zkHub, permit, [wallet, token, spender], encodeAbiParameters(args, [75n, 999, 1])),
      event(zkHub, lockdown, [wallet], encodeAbiParameters([{ type: 'address' }, { type: 'address' }], [token, spender])),
    ];
    for (const log of events) {
      const activity = collectWalletActivity([log], { from: wallet, chainId: 324 }, ether);
      expect(getDiscoveredAssets(activity).tokens).toEqual([{ address: token, balanceMayChange: false }]);
    }
    expect(collectWalletActivity(events, { from: wallet, chainId: 1 }, ether).tokens).toEqual([]);
    expect(collectWalletActivity(events, { from: spender, chainId: 324 }, ether).tokens).toEqual([]);
    expect(getDiscoveredAssets(collectWalletActivity([grant], { from: wallet, chainId: 1337 }, ether)).tokens).toEqual([
      { address: token, balanceMayChange: false },
    ]);
  });

  it.each([
    { label: 'maximum duration with a finite cap', before: [0n, 0], after: [25n, 2 ** 48 - 1], limit: '25', expiresAt: null },
    { label: 'shorter duration alone', before: [50n, 200], after: [50n, 120], limit: '50', expiresAt: 120 },
    { label: 'lower cap with a longer duration', before: [50n, 120], after: [25n, 200], limit: '25', expiresAt: 200 },
    { label: 'unlimited through this block', before: [50n, 99], after: [maxUint160, 100], limit: 'unlimited', expiresAt: 100 },
  ] as const)('reports the resulting terms for $label', async ({ before, after, limit, expiresAt }) => {
    const quantity = limit === 'unlimited' ? limit : { unit: 'base', value: limit };
    expect(await permission(before, after)).toEqual([{ ...subject, action: 'approve', quantity, expiresAt }]);
  });

  it('keeps a reduced delegated cap distinct from revoking a direct approval for the same spender', async () => {
    const direct = encodeFunctionData({ abi: erc20Abi, functionName: 'allowance', args: [wallet, spender] });
    const revoke = event(token, 'Approval(address,address,uint256)', [wallet, spender], word(0n));
    const state = {
      [token]: { before: { [direct]: 50n }, after: { [direct]: 0n, [symbol]: 'revert', [decimals]: 'revert' } },
      [hub]: { before: { [allowance]: encoded([50n, 200]) }, after: { [allowance]: encoded([25n, 150]) } },
    } as const;
    const changes = await effects([grant, revoke], state, [approve(0n)]);

    expect(changes).to.have.deep.members([
      { ...subject, action: 'reduceApproval', quantity: { unit: 'base', value: '25' }, expiresAt: 150 },
      { asset: subject.asset, spender, action: 'revoke' },
    ]);
  });

  it('distinguishes cleared, unchanged, expired and unreadable permissions', async () => {
    expect(await permission([50n, 120], [0n, 200])).toEqual([{ ...subject, action: 'revoke' }]);
    expect(await permission([50n, 120], [50n, 120])).toEqual([]);
    expect(await permission([50n, 99], [30n, 98])).toEqual([]);
    expect(await permission([50n, 120], null)).toEqual([{ ...subject, action: 'unavailable', subject: 'approval' }]);
  });
});

function encoded(terms: Terms): Hex {
  return encodeAbiParameters(args, [...terms, 0]);
}

function permission(before: Terms, after: Terms | null): Promise<Effect[]> {
  return effects([grant], {
    [token]: { after: { [symbol]: 'revert', [decimals]: 'revert' } },
    [hub]: { before: { [allowance]: encoded(before) }, after: { [allowance]: after ? encoded(after) : 'revert' } },
  });
}
