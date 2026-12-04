import { type Address } from '@solana/addresses';
import { formatUnits, parseUnits } from 'viem';

import { type ChainId } from '@/features/network/types/backendNetworks';
import { SolanaCluster, type PreparedRouteExecution, type RouteAsset } from '@rainbow-me/solana-sdk';

export const SOL = { location: 'solana', kind: 'native', cluster: SolanaCluster.Mainnet } as const;
export const solanaToken = (mint: Address) =>
  ({ location: 'solana', kind: 'token', cluster: SolanaCluster.Mainnet, address: mint }) as const;

type SwapAssetMetadata = {
  id: string;
  name: string;
  symbol: string;
  network: string;
  decimals: number;
  iconUrl?: string;
  isVerified?: boolean;
};
export type EvmSwapAsset = SwapAssetMetadata & {
  chain: 'evm';
  asset: RouteAsset<'evm'> & { chainId: ChainId };
};
export type SolanaSwapAsset = SwapAssetMetadata & {
  chain: 'solana';
  network: 'Solana';
  asset: RouteAsset<'solana'>;
};
export type SwapAsset = EvmSwapAsset | SolanaSwapAsset;

export type SwapReview = {
  inputAsset: SwapAsset;
  outputAsset: SwapAsset;
  input: bigint;
  prepared: PreparedRouteExecution;
};

export function isSameRouteAsset(left: RouteAsset, right: RouteAsset): boolean {
  if (left.location === 'solana' && right.location === 'solana')
    return (
      left.cluster === right.cluster &&
      (left.kind === 'native' ? right.kind === 'native' : right.kind === 'token' && left.address === right.address)
    );
  if (left.location === 'evm' && right.location === 'evm')
    return (
      left.chainId === right.chainId &&
      (left.kind === 'native'
        ? right.kind === 'native'
        : right.kind === 'erc20' && left.address.toLowerCase() === right.address.toLowerCase())
    );
  return false;
}

export function swapInputAmount(value: string, asset: SwapAsset): bigint {
  const decimals = asset.decimals;
  if (!/^\d+(\.\d*)?$/.test(value) || (value.split('.')[1]?.length ?? 0) > decimals) throw new Error('Enter a valid token amount.');
  const amount = parseUnits(value, decimals);
  if (amount <= 0n) throw new Error('Enter an amount greater than zero.');
  if (asset.chain !== 'evm' && amount > 18_446_744_073_709_551_615n) throw new Error('Amount exceeds the Solana token limit.');
  return amount;
}

export function swapMaxAmount(asset: SwapAsset, balance: bigint): string {
  return formatUnits(balance > 0n ? balance : 0n, asset.decimals);
}

export function validateSwapReview(trade: SwapReview): void {
  const { review } = trade.prepared;
  const expected = trade.outputAsset;
  const output = review.output;
  const matches = isSameRouteAsset(output.asset, expected.asset);
  if (isSameRouteAsset(trade.inputAsset.asset, trade.outputAsset.asset) || trade.input <= 0n || review.inputAmount !== trade.input)
    throw new Error('The quote does not match the selected swap.');
  if (review.sponsorship !== 'full' || (trade.inputAsset.chain === 'evm' && !review.gasless))
    throw new Error('Full provider sponsorship is required.');
  if (
    !matches ||
    output.decimals !== expected.decimals ||
    output.amount <= 0n ||
    output.minimumAmount === undefined ||
    output.minimumAmount <= 0n ||
    output.minimumAmount > output.amount
  )
    throw new Error('The quote is missing the expected output or minimum received amount.');
  if (review.expiresAt <= BigInt(Math.floor(Date.now() / 1000))) throw new Error('Quote expired. Review a new quote before signing.');
}

/** Round down to base units so a percentage never exceeds the spendable balance. */
export function swapPercentageAmount(asset: SwapAsset, balance: bigint, percentage: number): string {
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 1) throw new Error('Invalid swap percentage.');
  const max = parseUnits(swapMaxAmount(asset, balance), asset.decimals);
  return formatUnits((max * BigInt(Math.floor(percentage * 10000))) / 10000n, asset.decimals);
}

export function editSwapAmount(current: string, key: number | '.' | 'backspace', decimals: number): string {
  'worklet';
  if (key === 'backspace') return current.length > 1 ? current.slice(0, -1) : '0';
  if (key === '.') return current.includes('.') || decimals === 0 ? current : `${current}.`;
  if (!Number.isInteger(key) || key < 0 || key > 9 || current.length >= 78) return current;
  if (current.includes('.') && current.split('.')[1].length >= decimals) return current;
  return current === '0' ? String(key) : `${current}${key}`;
}
