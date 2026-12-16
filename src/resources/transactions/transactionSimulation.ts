import { metadataPOSTClient } from '@/graphql';
import type { SimulateTransactionsQueryVariables } from '@/graphql/__generated__/metadataPOST';

/**
 * Returns backend estimates for a batch. A rejected scan is not an empty result.
 */
export const simulateTransactions = async (args: SimulateTransactionsQueryVariables) => {
  if (!args.transactions) return [];
  const response = await metadataPOSTClient.simulateTransactions(args, { throwOnErrorsWithoutData: true });
  return response?.simulateTransactions ?? [];
};
