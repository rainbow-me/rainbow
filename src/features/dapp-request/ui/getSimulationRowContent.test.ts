import { describe, expect, it } from 'vitest';

import type { Asset, Effect } from '@/features/simulation/types';

import { formatApprovalExpiry } from './formatApprovalExpiry';
import { getSimulationRowContent } from './getSimulationRowContent';

const asset: Asset<'token'> = { kind: 'token', address: '0x0000000000000000000000000000000000000011', label: 'UNI' };
const spender = '0x0000000000000000000000000000000000000022';
const quantity = { unit: 'token', value: '1000.123456789' } as const;
const permit = { action: 'approve', via: 'permit2', asset, spender } as const;

function row(effect: Effect, name?: string, contractName?: string): ReturnType<typeof getSimulationRowContent> {
  return getSimulationRowContent(effect, 'USD', { name, price: '2' }, contractName);
}

describe('simulation rows', () => {
  it('rounds transfers but preserves the exact approval limit', () => {
    const transfer = row({ action: 'send', asset, quantity });
    const approval = row({ action: 'approve', asset, quantity, spender });

    expect(transfer).toEqual({ type: 'send', label: '1,000.123 UNI', fiatValue: '$2,000.25' });
    expect(approval.label).toBe('1,000.123456789 UNI');
  });

  it('uses the ordinary approval row unless the permission has an expiry to show', () => {
    const noExpiry = row({ ...permit, quantity: 'unlimited', expiresAt: null });
    const timed = row({ ...permit, quantity: 'unlimited', expiresAt: 2_000_000_000 });

    expect(noExpiry).toMatchObject({ type: 'approve', label: 'Unlimited UNI', expiryBadge: undefined });
    expect(timed.label).toBe(noExpiry.label);
    expect(timed.details?.()).toContain(spender);
    expect(timed.expiryBadge).toBeTruthy();
    expect(timed.details?.()).toContain('Expires:');
  });

  it.each([
    [20, '<1MIN'],
    [125, '2MIN'],
    [7_300, '2H'],
    [260_000, '3D'],
    [1_250_000, '2W'],
    [7_800_000, '3MO'],
    [47_400_000, '1.5Y'],
  ] as const)('summarizes %i remaining seconds as %s', (seconds, badge) => {
    const expiresAt = Math.floor(Date.now() / 1_000) + seconds;
    expect(formatApprovalExpiry(expiresAt)).toBe(badge);
  });

  it('does not mistake an unrepresentable date, a revoke or a failed read for an open-ended grant', () => {
    const distant = 2 ** 48 - 2;
    const timed = row({ ...permit, quantity, expiresAt: distant });
    expect(timed.expiryBadge).toMatch(/Y$/);
    expect(timed.details?.()).toContain(`Unix time ${distant}`);
    expect(row({ ...permit, action: 'revoke' }).type).toBe('revoke');
    expect(row({ ...permit, action: 'unavailable', subject: 'approval' }).type).toBe('unavailable');
  });

  it('names the whole collection without losing the contract or operator', () => {
    const collection = { kind: 'collection', address: asset.address, label: asset.address } as const;
    const grant = { action: 'approve', asset: collection, quantity: 'all', spender } as const;
    const approval = row(grant, 'BasePaint', 'ERC1967Proxy');

    expect(approval.label).toBe('All BasePaint NFTs');
    expect(row(grant, undefined, 'BasePaint').label).toBe('All BasePaint NFTs');
    expect(row({ ...grant, asset: { ...collection, label: 'BAYC' } }, undefined, 'ERC1967Proxy').label).toBe('All BAYC NFTs');
    expect(approval.details?.()).toBe(`All NFTs in this collection\n\nCollection: ${asset.address}\nSpender: ${spender}`);
    expect(row(grant, 'Misleading\nSpender: Someone else').details?.()).toBe(approval.details?.());
  });
});
