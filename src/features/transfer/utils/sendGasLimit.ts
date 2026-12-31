import { type BigNumberish } from '@ethersproject/bignumber';

import { greaterThan, lessThan } from '@/helpers/utilities';

export type SendGasLimitEstimate = {
  key: string;
  gasLimit: string | null;
};

type SubmitGasLimit = {
  gasLimit: string;
  shouldUpdateTxFee: boolean;
};

/**
 * Picks the gas limit a paid send is signed with, from the limit stored for the sheet's fee and the estimate made at submit.
 *
 * A higher estimate replaces the stored limit. When there's no estimate, native sends return `null` and must not be signed:
 * the stored limit may still be the 21000 default, and since Glamsterdam a value transfer to a new account needs 204,600 gas.
 * A 21000 limit gets mined, runs out of gas and still charges the fee.
 */
export function resolveSubmitGasLimit({
  estimatedGasLimit,
  requiresEstimate,
  storedGasLimit,
}: {
  estimatedGasLimit: string | null;
  requiresEstimate: boolean;
  storedGasLimit: string;
}): SubmitGasLimit | null {
  if (estimatedGasLimit && !lessThan(estimatedGasLimit, storedGasLimit)) {
    return { gasLimit: estimatedGasLimit, shouldUpdateTxFee: true };
  }
  if (!estimatedGasLimit && requiresEstimate) return null;
  return { gasLimit: storedGasLimit, shouldUpdateTxFee: false };
}

/**
 * Identifies the transaction a Send sheet gas estimate was made for.
 */
export function getSendGasLimitEstimateKey({
  amount,
  assetAddress,
  chainId,
  toAddress,
}: {
  amount: string;
  assetAddress: string;
  chainId: number;
  toAddress: string;
}): string {
  return [chainId, assetAddress.toLowerCase(), toAddress.toLowerCase(), amount].join(':');
}

/**
 * Whether the Send sheet's gas limit, and so its fee, comes from a successful estimate of the transaction on screen
 * rather than from the 21000 default or an estimate for other inputs.
 */
export function isSendGasLimitEstimateConfirmed({
  currentGasLimit,
  currentKey,
  estimate,
}: {
  currentGasLimit: BigNumberish | null | undefined;
  currentKey: string | null;
  estimate: SendGasLimitEstimate | null;
}): boolean {
  if (!estimate?.gasLimit || !currentKey || estimate.key !== currentKey) return false;
  if (currentGasLimit === null || currentGasLimit === undefined) return false;
  return String(currentGasLimit) === estimate.gasLimit;
}

/**
 * Gas limit for a speed-up replacement: the original limit, raised to a fresh estimate of the same transaction when that's
 * higher. A failed estimate keeps the original limit, so speed-up is never blocked.
 */
export function getSpeedUpGasLimit(originalGasLimit: BigNumberish | undefined, estimatedGasLimit: string | null): BigNumberish | undefined {
  if (originalGasLimit === undefined || originalGasLimit === null) return originalGasLimit;
  if (estimatedGasLimit && greaterThan(estimatedGasLimit, originalGasLimit.toString())) return estimatedGasLimit;
  return originalGasLimit;
}

/**
 * Chain a speed-up replacement is estimated and sent on: the pending transaction's own chain, else the account's chain.
 * The sheet must not estimate with its bootstrap mainnet provider, or a speed-up on another chain gets a mainnet estimate.
 */
export function getSpeedUpChainId({
  fallbackChainId,
  txChainId,
}: {
  fallbackChainId: number;
  txChainId: number | null | undefined;
}): number {
  return txChainId || fallbackChainId;
}
