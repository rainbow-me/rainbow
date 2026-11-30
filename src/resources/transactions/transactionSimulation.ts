import { metadataPOSTClient } from '@/graphql';
import type {
  MessageResult,
  SimulateMessageQueryVariables,
  SimulateTransactionsQueryVariables,
  TransactionResult,
} from '@/graphql/__generated__/metadataPOST';

// The backend reports a failed simulation (e.g. its scanner rejecting the request) as GraphQL errors with a
// null result, which must not read as an empty simulation, so both calls throw on it.
export const simulateTransactions = async (args: SimulateTransactionsQueryVariables) => {
  if (!args.transactions) return [];
  const response = await metadataPOSTClient.simulateTransactions(args, { throwOnErrorsWithoutData: true });
  return response?.simulateTransactions ?? [];
};

export const simulateTransaction = async (args: SimulateTransactionsQueryVariables): Promise<Partial<TransactionResult>> => {
  const [result] = await simulateTransactions(args);
  return result ?? {};
};

export const simulateMessage = async (args: SimulateMessageQueryVariables, signal?: AbortSignal): Promise<Partial<MessageResult>> => {
  const response = await metadataPOSTClient.simulateMessage(args, { throwOnErrorsWithoutData: true, signal });
  return response?.simulateMessage ?? {};
};
