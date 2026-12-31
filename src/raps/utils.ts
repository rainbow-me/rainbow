import { type Block } from '@ethersproject/abstract-provider';
import { BigNumber } from '@ethersproject/bignumber';
import { Contract, type PopulatedTransaction } from '@ethersproject/contracts';
import { type StaticJsonRpcProvider } from '@ethersproject/providers';
import { erc20Abi, type Chain } from 'viem';
import { mainnet } from 'viem/chains';

import { type SwapsGasFeeParamsBySpeed } from '@/features/gas/hooks/useSelectedGas';
import type {
  GasFeeParamsBySpeed,
  LegacyGasFeeParamsBySpeed,
  LegacyTransactionGasParamAmounts,
  TransactionGasParamAmounts,
} from '@/features/gas/types/gas';
import gasUtils from '@/features/gas/utils/gas';
import { gasUnits } from '@/features/gas/utils/gasUnits';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import type { Transaction } from '@/graphql/__generated__/metadataPOST';
import { toHexNoLeadingZeros } from '@/handlers/web3';
import { add, greaterThan, multiply } from '@/helpers/utilities';
import { ensureError, logger, RainbowError } from '@/logger';
import { simulateTransactions } from '@/resources/transactions/transactionSimulation';
import { getQuoteExecutionDetails, type CrosschainQuote, type Quote } from '@rainbow-me/swaps';

import { getQuoteAllowanceTargetAddress } from './validation';

export const CHAIN_IDS_WITH_TRACE_SUPPORT: ChainId[] = [mainnet.id];
export const SWAP_GAS_PADDING = 1.1;

const GAS_LIMIT_INCREMENT = 50000;
// Highest limit the approval-swap search tries. Glamsterdam's state gas pushes some multi-hop routes past 1M,
// and a swap that needs more than this falls back to the quote's default gas limit.
const MAX_SEARCHED_GAS_LIMIT = 1_500_000;
const EXTRA_GAS_PADDING = 1.5;
const TRACE_CALL_BLOCK_NUMBER_OFFSET = 20;

export const overrideWithFastSpeedIfNeeded = ({
  gasParams,
  chainId,
  gasFeeParamsBySpeed,
}: {
  gasParams: TransactionGasParamAmounts | LegacyTransactionGasParamAmounts;
  chainId: number;
  gasFeeParamsBySpeed: SwapsGasFeeParamsBySpeed | GasFeeParamsBySpeed | LegacyGasFeeParamsBySpeed;
}): TransactionGasParamAmounts | LegacyTransactionGasParamAmounts => {
  if (chainId !== ChainId.mainnet) {
    return gasParams;
  }
  const transactionGasParams = gasParams as TransactionGasParamAmounts;
  const txnGasFeeParamsBySpeed = gasFeeParamsBySpeed as GasFeeParamsBySpeed;

  const fastMaxPriorityFeePerGas = txnGasFeeParamsBySpeed?.[gasUtils.FAST]?.maxPriorityFeePerGas?.amount;

  const fastMaxFeePerGas = add(txnGasFeeParamsBySpeed?.[gasUtils.FAST]?.maxBaseFee?.amount, fastMaxPriorityFeePerGas);

  if (greaterThan(fastMaxFeePerGas, transactionGasParams?.maxFeePerGas || 0)) {
    transactionGasParams.maxFeePerGas = fastMaxFeePerGas;
  }

  if (greaterThan(fastMaxPriorityFeePerGas, transactionGasParams?.maxPriorityFeePerGas || 0)) {
    transactionGasParams.maxPriorityFeePerGas = fastMaxPriorityFeePerGas;
  }

  return transactionGasParams;
};

const getStateDiff = async (provider: StaticJsonRpcProvider, quote: Quote | CrosschainQuote): Promise<unknown> => {
  const tokenAddress = quote.sellTokenAddress;
  const fromAddr = quote.from;
  const toAddr = getQuoteAllowanceTargetAddress(quote);
  const tokenContract = new Contract(tokenAddress, erc20Abi, provider);
  const approvalAmount = quote.sellAmount;

  const { number: blockNumber } = await (provider.getBlock as () => Promise<Block>)();

  // Get data
  const { data } = await tokenContract.populateTransaction.approve(toAddr, approvalAmount);

  // trace_call default params
  const callParams = [
    {
      data,
      from: fromAddr,
      to: tokenAddress,
      value: '0x0',
    },
    ['stateDiff'],
    toHexNoLeadingZeros(blockNumber - TRACE_CALL_BLOCK_NUMBER_OFFSET),
  ];

  const trace = await provider.send('trace_call', callParams);

  if (trace.stateDiff) {
    const slotAddress = Object.keys(trace.stateDiff[tokenAddress]?.storage)?.[0];
    if (slotAddress) {
      const formattedStateDiff = {
        [tokenAddress]: {
          stateDiff: {
            [slotAddress]: BigNumber.from(approvalAmount).toHexString(),
          },
        },
      };
      return formattedStateDiff;
    }
  }
};

export const getClosestGasEstimate = async (estimationFn: (gasEstimate: number) => Promise<boolean>): Promise<string> => {
  // From 200k to MAX_SEARCHED_GAS_LIMIT
  const gasEstimates = Array.from(Array(MAX_SEARCHED_GAS_LIMIT / GAS_LIMIT_INCREMENT + 1).keys())
    .filter(x => x > 3)
    .map(x => x * GAS_LIMIT_INCREMENT);

  let start = 0;
  let end = gasEstimates.length - 1;

  let highestFailedGuess = null;
  let lowestSuccessfulGuess = null;
  let lowestFailureGuess = null;
  // guess is typically middle of array
  let guessIndex = Math.floor((end - start) / 2);
  while (end > start) {
    const gasEstimationSucceded = await estimationFn(gasEstimates[guessIndex]);
    if (gasEstimationSucceded) {
      if (!lowestSuccessfulGuess || guessIndex < lowestSuccessfulGuess) {
        lowestSuccessfulGuess = guessIndex;
      }
      end = guessIndex;
      guessIndex = Math.max(Math.floor((end + start) / 2) - 1, highestFailedGuess || 0);
    } else if (!gasEstimationSucceded) {
      if (!highestFailedGuess || guessIndex > highestFailedGuess) {
        highestFailedGuess = guessIndex;
      }
      if (!lowestFailureGuess || guessIndex < lowestFailureGuess) {
        lowestFailureGuess = guessIndex;
      }
      start = guessIndex;
      guessIndex = Math.ceil((end + start) / 2);
    }

    if (
      (highestFailedGuess !== null && highestFailedGuess + 1 === lowestSuccessfulGuess) ||
      lowestSuccessfulGuess === 0 ||
      (lowestSuccessfulGuess !== null && lowestFailureGuess === lowestSuccessfulGuess - 1)
    ) {
      return String(gasEstimates[lowestSuccessfulGuess]);
    }

    if (highestFailedGuess === gasEstimates.length - 1) {
      return '-1';
    }
  }
  return '-1';
};

export function getFallbackGasLimitForTrade(chainId: Chain['id']): string {
  const basicSwapGasLimit = useBackendNetworksStore.getState().getChainGasUnits(chainId).basic.swap;
  return multiply(basicSwapGasLimit, EXTRA_GAS_PADDING);
}

export function getDefaultGasLimitForTrade(quote: Quote, chainId: Chain['id']): string {
  return quote.defaultGasLimit || getFallbackGasLimitForTrade(chainId);
}

export const estimateSwapGasLimitWithFakeApproval = async (
  provider: StaticJsonRpcProvider,
  quote: Quote | CrosschainQuote
): Promise<string | undefined> => {
  let stateDiff: unknown;

  try {
    stateDiff = await getStateDiff(provider, quote);
    const { router, methodName, params, methodArgs } = getQuoteExecutionDetails(quote, { from: quote.from }, provider);

    const { data } = await router.populateTransaction[methodName](...(methodArgs ?? []), params);

    const gasLimit = await getClosestGasEstimate(async (gas: number) => {
      const callParams = [
        {
          data,
          from: quote.from,
          gas: toHexNoLeadingZeros(String(gas)),
          gasPrice: toHexNoLeadingZeros(`100000000000`),
          to: getQuoteAllowanceTargetAddress(quote),
          value: '0x0', // 100 gwei
        },
        'latest',
      ];

      try {
        await provider.send('eth_call', [...callParams, stateDiff]);
        return true;
      } catch (e) {
        return false;
      }
    });
    if (gasLimit && greaterThan(gasLimit, gasUnits.basic_swap[ChainId.mainnet])) {
      return gasLimit;
    }
  } catch (e) {
    //
  }
  return undefined;
};

export const populateSwap = async ({
  provider,
  quote,
}: {
  provider: StaticJsonRpcProvider;
  quote: Quote | CrosschainQuote;
}): Promise<PopulatedTransaction | null> => {
  if (quote.swapType === 'cross-chain') {
    return {
      to: quote.to,
      from: quote.from,
      data: quote.data,
      value: BigNumber.from(quote.value),
    };
  } else {
    try {
      const { router, methodName, params, methodArgs } = getQuoteExecutionDetails(quote, { from: quote.from }, provider);
      const swapTransaction = await router.populateTransaction[methodName](...(methodArgs ?? []), params);
      return swapTransaction;
    } catch (e) {
      return null;
    }
  }
};

/**
 * Estimates pre-sign gas for non-atomic, non-delegated RAP steps.
 */
export async function estimateTransactionsGasLimit({
  chainId,
  steps,
}: {
  chainId: ChainId;
  steps: {
    transaction: Transaction | null;
    label: string;
    fallbackEstimate?: () => Promise<string | undefined>;
  }[];
}): Promise<string | undefined> {
  // Filter to only steps with valid transactions
  const activeSteps = steps.filter((step): step is (typeof steps)[number] & { transaction: Transaction } => step.transaction !== null);

  if (activeSteps.length === 0) {
    return undefined;
  }

  // Unknown support (networks persisted before the field existed) still tries the simulation.
  const simulationSupport = useBackendNetworksStore.getState().getChainSimulationSupport(chainId);
  if (simulationSupport && (!simulationSupport.enabled || (activeSteps.length > 1 && !simulationSupport.bulk))) {
    return undefined;
  }

  const transactions = activeSteps.map(step => step.transaction);

  let results: Awaited<ReturnType<typeof simulateTransactions>>;
  try {
    results = await simulateTransactions({ chainId, transactions });
  } catch (e) {
    logger.warn('[estimateTransactionsGasLimit]: Simulation request failed', {
      chainId,
      transactionCount: transactions.length,
      message: ensureError(e).message,
    });
    return undefined;
  }

  try {
    if (results.length !== activeSteps.length) {
      logger.warn('[estimateTransactionsGasLimit]: Simulation result count mismatch', {
        chainId,
        expected: activeSteps.length,
        received: results.length,
      });
      return undefined;
    }

    const gasEstimates = await Promise.all(
      results.map(async (res, index) => {
        const step = activeSteps[index];
        let gasEstimate = res?.gas?.estimate;

        if (!gasEstimate) {
          logger.warn(`[estimateTransactionsGasLimit]: Simulation failed for ${step.label}`, {
            message: res?.error?.message,
          });

          if (step.fallbackEstimate) {
            gasEstimate = await step.fallbackEstimate();
          }
        }

        if (!gasEstimate) {
          throw new Error(`Failed to estimate gas for ${step.label}`);
        }

        return gasEstimate;
      })
    );

    return gasEstimates.reduce((acc, limit) => add(acc, limit), '0');
  } catch (e) {
    logger.error(new RainbowError('[estimateTransactionsGasLimit]: Failed to estimate'), {
      message: ensureError(e).message,
    });
    return undefined;
  }
}
