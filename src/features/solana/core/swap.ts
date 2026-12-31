import { address, type Address } from '@solana/addresses';
import { getAddress } from 'viem';

import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { SolanaCluster, type PreparedRouteExecution, type RouteAsset } from '@rainbow-me/solana-sdk';

export const SOL = { location: 'solana', kind: 'native', cluster: SolanaCluster.Mainnet } as const;
export const solanaToken = (mint: Address) =>
  ({ location: 'solana', kind: 'token', cluster: SolanaCluster.Mainnet, address: mint }) as const;

export function toRouteAsset(token: SwapTokenListAsset): (RouteAsset<'evm'> & { chainId: ChainId }) | RouteAsset<'solana'> {
  if (isEvmChainId(token.chainId)) {
    return token.isNativeAsset
      ? { location: 'evm', kind: 'native', chainId: token.chainId }
      : { location: 'evm', kind: 'erc20', chainId: token.chainId, address: getAddress(token.address) };
  }
  return token.isNativeAsset ? SOL : solanaToken(address(token.address));
}

export type SwapReview = {
  inputAsset: SwapTokenListAsset;
  outputAsset: SwapTokenListAsset;
  input: bigint;
  /** The route was requested without a network fee for the wallet to pay. */
  requestedGasless: boolean;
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

export function validateSwapReview(trade: SwapReview): void {
  const { review } = trade.prepared;
  const expected = trade.outputAsset;
  const output = review.output;
  const source = toRouteAsset(trade.inputAsset);
  const destination = toRouteAsset(expected);
  const matches = isSameRouteAsset(output.asset, destination);
  if (isSameRouteAsset(source, destination) || trade.input <= 0n || review.inputAmount !== trade.input)
    throw new Error('The quote does not match the selected swap.');
  if (trade.requestedGasless && !review.gasless) throw new Error('The quote requires an unexpected network fee.');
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
