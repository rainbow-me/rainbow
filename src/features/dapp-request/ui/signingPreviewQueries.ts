import { useQuery, useQueryClient, type UseQueryOptions, type UseQueryResult } from '@tanstack/react-query';

import type { NativeCurrencyKey } from '@/features/currency/types';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import type { ChainId } from '@/features/network/types/backendNetworks';
import { metadataClient } from '@/graphql';
import type { SigningTokenQuery } from '@/graphql/__generated__/metadata';
import { TransactionScanResultType } from '@/graphql/__generated__/metadataPOST';
import { GraphQLResponseError } from '@/graphql/utils/getFetchRequester';

import { previewTransaction, type TransactionPreview, type TransactionPreviewRequest } from '../data/previewTransaction';
import { scanMessage, type MessageScan, type MessageScanRequest } from '../data/scanMessage';
import type { PrepareIcon } from '../data/simulationAssets';
import { signingQueryContext } from './SigningQueryProvider';

/** A message signing request. Its RPC URL is used only to verify a Permit2 deployment. */
export type SigningMessage = MessageScanRequest & { previewId: string; rpcUrl: string };

/** The unsigned transaction and preview ID for one signing request. */
export type SigningTransaction = TransactionPreviewRequest & { previewId: string };

/** Each new request has its own preview ID, even when its payload matches an earlier request. */
export type SigningRequest = SigningTransaction | SigningMessage;

type SigningWarning = { scan?: TransactionScanResultType; failed: boolean };

function previewKey(request: SigningRequest, currency: NativeCurrencyKey): readonly unknown[] {
  return ['signingPreview', request.previewId, currency];
}

function selectWarning(result: TransactionPreview | MessageScan): SigningWarning | undefined {
  const scan = 'scan' in result && result.scan !== TransactionScanResultType.Ok ? result.scan : undefined;
  const failed = 'failed' in result;
  return scan || failed ? { scan, failed } : undefined;
}

/**
 * Shares token identity and artwork within this signing request.
 */
export function signingTokenQuery(chainId: ChainId, address: string): UseQueryOptions<SigningTokenQuery> {
  return {
    context: signingQueryContext,
    queryKey: ['signingToken', chainId, address.toLowerCase()],
    enabled: !!chainId && !!address,
    queryFn: ({ signal }) => metadataClient.signingToken({ chainId, address }, { signal }),
  };
}

/**
 * Subscribes the signing controls to warnings without starting another fetch.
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
 * Publishes rows at the reveal deadline without ending the fetch. Unmounting
 * the preview can still cancel pending metadata and image loads.
 */
export function useTransactionPreview(
  request: SigningTransaction,
  currency: NativeCurrencyKey,
  prepareIcon: PrepareIcon
): UseQueryResult<TransactionPreview> {
  const client = useQueryClient({ context: signingQueryContext });
  return useQuery({
    context: signingQueryContext,
    queryKey: previewKey(request, currency),
    queryFn: ({ queryKey, signal }) =>
      previewTransaction(request, currency, prepareIcon, preview => client.setQueryData(queryKey, preview), signal),
  });
}

/**
 * Retries transport failures, not requests rejected by the scanner.
 */
export function useMessageScan(
  request: SigningMessage,
  currency: NativeCurrencyKey
): { data?: MessageScan; error: unknown; pending: boolean } {
  const enabled = useBackendNetworksStore(s => s.getChainSimulationSupport(request.chainId)?.enabled ?? true);

  const { data, error, status } = useQuery({
    context: signingQueryContext,
    enabled,
    queryKey: previewKey(request, currency),
    queryFn: ({ signal }) => scanMessage(request, currency, signal),
    retry: (failureCount, error) => failureCount < 3 && !(error instanceof GraphQLResponseError),
  });

  return { data, error, pending: enabled && status === 'loading' };
}
