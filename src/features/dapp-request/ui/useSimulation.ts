import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { NativeCurrencyKey } from '@/features/currency/types';
import type { ChainId } from '@/features/network/types/backendNetworks';
import type { TransactionErrorType, TransactionScanResultType, TransactionSimulationResult } from '@/graphql/__generated__/metadataPOST';
import { GraphQLResponseError } from '@/graphql/utils/getFetchRequester';
import { simulateMessage } from '@/resources/transactions/transactionSimulation';

import { previewTransaction, type TransactionPreviewRequest } from '../data/previewTransaction';
import type { PrepareIcon, SimulationRow } from '../data/simulationAssets';
import { isPersonalSign } from '../utils/requestMethods';
import { signingQueryContext } from './SigningQueryProvider';

type MessageRequest = { address: string; chainId: ChainId; method: string; message: string; domain: string };
type SigningRequest = { previewId: string } & (TransactionPreviewRequest | MessageRequest);

type SimulationResult = {
  rows?: SimulationRow[];
  simulationData?: TransactionSimulationResult;
  simulationError?: TransactionErrorType;
  simulationScanResult?: TransactionScanResultType;
};

const EMPTY_SIMULATION: Readonly<TransactionSimulationResult> = { in: [], out: [], approvals: [] };

/**
 * Runs one in-memory preview per signing request. Only typed-message scans retry;
 * personal signatures have no simulation, and transaction previews are never replayed from disk.
 */
export function useSimulation(
  request: SigningRequest,
  currency: NativeCurrencyKey,
  prepareIcon: PrepareIcon
): UseQueryResult<SimulationResult> {
  const isMessage = 'method' in request;
  const enabled = !!request.address && !!request.chainId && !(isMessage && isPersonalSign(request.method));

  return useQuery<SimulationResult>({
    context: signingQueryContext,
    queryKey: ['signingPreview', request.previewId, isMessage ? null : currency],
    queryFn: ({ signal }) => (isMessage ? scanMessage(request, signal) : previewTransaction(request, currency, prepareIcon, signal)),
    enabled,
    retry: isMessage && retryMessageScan,
  });
}

async function scanMessage(request: MessageRequest, signal?: AbortSignal): Promise<SimulationResult> {
  const { simulation, error, scanning } = await simulateMessage(
    {
      address: request.address,
      chainId: request.chainId,
      domain: request.domain,
      message: { method: request.method, params: [request.message] },
    },
    signal
  );

  if (error) return { simulationError: error.type, simulationScanResult: scanning?.result };

  return { simulationData: simulation ?? EMPTY_SIMULATION, simulationScanResult: scanning?.result };
}

function retryMessageScan(failureCount: number, error: unknown): boolean {
  return failureCount < 3 && !(error instanceof GraphQLResponseError);
}
