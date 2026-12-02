import { useQuery, useQueryClient } from '@tanstack/react-query';

import type { NativeCurrencyKey } from '@/features/currency/types';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import type { ChainId } from '@/features/network/types/backendNetworks';
import { TransactionErrorType, TransactionScanResultType, type TransactionSimulationAsset } from '@/graphql/__generated__/metadataPOST';
import { GraphQLResponseError } from '@/graphql/utils/getFetchRequester';
import { simulateMessage } from '@/resources/transactions/transactionSimulation';

import { previewTransaction, type TransactionPreview, type TransactionPreviewRequest } from '../data/previewTransaction';
import type { PrepareIcon } from '../data/simulationAssets';
import { PERSONAL_SIGN } from '../utils/requestMethods';
import { signingQueryContext } from './SigningQueryProvider';
import { useSignedApproval, type SignedApproval } from './useSignedApproval';

type MessageRequest = { address: string; chainId: ChainId; rpcUrl: string; method: string; message: string; domain: string };
export type SigningRequest = { previewId: string } & (TransactionPreviewRequest | MessageRequest);

/** Display values returned by the typed-message scanner, in the scanner's units. */
export type MessageEffect = {
  eventType: 'approve' | 'send' | 'receive';
  asset: TransactionSimulationAsset;
  amount: string;
  price?: number;
};

type SimulationResult = (TransactionPreview | { rows: MessageEffect[] | null }) & { scan?: TransactionScanResultType };
type SigningWarning = { scan?: TransactionScanResultType; failed: boolean };
type ApprovalPreview = { approval: SignedApproval; scan?: TransactionScanResultType };
export type SigningPreview = { data?: SimulationResult | ApprovalPreview; error: unknown; pending: boolean };

function previewKey(request: SigningRequest, currency: NativeCurrencyKey): readonly unknown[] {
  return ['signingPreview', request.previewId, currency];
}

function selectWarning(result: SimulationResult): SigningWarning | undefined {
  const scan = result.scan === TransactionScanResultType.Ok ? undefined : result.scan;
  const failed = 'failed' in result;
  return scan || failed ? { scan, failed } : undefined;
}

/**
 * Observes only the warning used by the signing controls. The preview card owns the fetch.
 */
export function useSigningWarning(request: SigningRequest, currency: NativeCurrencyKey): SigningWarning | undefined {
  return useQuery({
    context: signingQueryContext,
    queryKey: previewKey(request, currency),
    enabled: false,
    select: selectWarning,
  }).data;
}

/**
 * Runs one in-memory preview per signing request. Only typed-message scans retry;
 * personal signatures have no simulation, and transaction previews are never replayed from disk.
 */
export function useSimulation(request: SigningRequest, currency: NativeCurrencyKey, prepareIcon: PrepareIcon): SigningPreview {
  const client = useQueryClient({ context: signingQueryContext });
  const isMessage = 'method' in request;
  const skipMessageScan =
    isMessage &&
    (request.method === PERSONAL_SIGN || useBackendNetworksStore.getState().getChainSimulationSupport(request.chainId)?.enabled === false);
  const enabled = !!request.address && !!request.chainId && !skipMessageScan;

  const { data, error, status } = useQuery<SimulationResult>({
    context: signingQueryContext,
    queryKey: previewKey(request, currency),
    queryFn: ({ queryKey, signal }) => {
      if (isMessage) return scanMessage(request, currency, signal);
      return previewTransaction(request, currency, prepareIcon, preview => client.setQueryData(queryKey, preview), signal);
    },
    enabled,
    retry: isMessage && retryMessageScan,
  });

  const local = useSignedApproval(request);

  if (data && 'failed' in data) return { data, error, pending: false };
  if (local.approval) return { data: { approval: local.approval, scan: data?.scan }, error: null, pending: false };

  return { data, error, pending: (enabled && status === 'loading') || local.pending };
}

async function scanMessage(request: MessageRequest, currency: NativeCurrencyKey, signal?: AbortSignal): Promise<SimulationResult> {
  const { simulation, error, scanning } = await simulateMessage(
    {
      address: request.address,
      chainId: request.chainId,
      currency,
      domain: request.domain,
      message: { method: request.method, params: [request.message] },
    },
    signal
  );

  const scan = scanning?.result;
  if (error?.type === TransactionErrorType.Unsupported) return { rows: null, scan };
  if (error) return { failed: true, scan };
  if (!simulation) return { rows: null, scan };

  const rows: MessageEffect[] = [];
  for (const grant of simulation.approvals ?? []) {
    if (grant) rows.push({ eventType: 'approve', asset: grant.asset, amount: grant.quantityAllowed });
  }
  for (const change of simulation.out ?? []) {
    if (change) rows.push({ eventType: 'send', asset: change.asset, amount: change.quantity, price: change.price });
  }
  for (const change of simulation.in ?? []) {
    if (change) rows.push({ eventType: 'receive', asset: change.asset, amount: change.quantity, price: change.price });
  }
  return { rows, scan };
}

function retryMessageScan(failureCount: number, error: unknown): boolean {
  return failureCount < 3 && !(error instanceof GraphQLResponseError);
}
