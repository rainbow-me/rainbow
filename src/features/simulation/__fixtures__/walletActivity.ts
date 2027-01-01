import { encodeFunctionData, erc20Abi, pad, toEventSelector, toHex, type Address, type Hex } from 'viem';

import type { ContractQuery, ContractResult } from '../internal/contractReader';
import { collectWalletActivity, type EventLog } from '../internal/transactionLogs';
import { readWalletChanges } from '../internal/walletChanges';
import type { Effect, NativeAsset, WalletCall } from '../types';

export const wallet = '0x0000000000000000000000000000000000000011';
export const peer = '0x0000000000000000000000000000000000000022';
export const spender = '0x0000000000000000000000000000000000000033';
export const token = '0x0000000000000000000000000000000000000044';

export const transaction = { from: wallet, chainId: 1337 } as const;
export const nativeAsset = {
  symbol: 'COIN',
  decimals: 18,
  erc20Address: '0x0000000000000000000000000000000000000055',
} satisfies NativeAsset;

type Getters = Record<Hex, bigint | Hex | 'revert' | 'absent'>;
type ContractState = { before?: Getters; after?: Getters };

/**
 * Encodes a direct approval for the fixture token and spender.
 */
export function approve(amount: bigint): WalletCall {
  return { to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [spender, amount] }) };
}

/**
 * Supplies only the declared getter results for each contract and phase.
 * Unexpected reads fail instead of quietly simulating a zero or a revert.
 */
export function effects(logs: EventLog[], state?: Record<string, ContractState>, calls?: readonly WalletCall[]): Promise<Effect[]> {
  function read(query: ContractQuery, phase: keyof ContractState): ContractResult {
    const value = state?.[query.target.toLowerCase()]?.[phase]?.[query.data];
    if (value === undefined) throw new Error(`Unexpected ${phase} read: ${query.target} ${query.data}`);
    if (value === 'absent') return { exists: false, success: true, data: '0x' };
    if (value === 'revert') return { exists: true, success: false, data: word(0n) };
    return { exists: true, success: true, data: typeof value === 'bigint' ? word(value) : value };
  }

  const activity = collectWalletActivity(logs, transaction, nativeAsset, calls);
  return readWalletChanges(activity, wallet, nativeAsset, async queries => ({
    timestamp: 100n,
    before: queries.before.map(query => read(query, 'before')),
    after: queries.after.map(query => read(query, 'after')),
  }));
}

/**
 * Builds a receipt event without inventing block or transaction provenance.
 */
export function event(address: Address, signature: string, indexed: (Address | bigint)[], data: Hex = '0x'): EventLog {
  return {
    address,
    data,
    topics: [toEventSelector(signature), ...indexed.map(value => (typeof value === 'bigint' ? word(value) : pad(value)))],
  };
}

/**
 * Encodes a single EVM return word.
 */
export function word(value: bigint): Hex {
  return toHex(value, { size: 32 });
}
