import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';

import type { NativeCurrencyKey } from '@/features/currency/types';
import type { ChainId } from '@/features/network/types/backendNetworks';

import { previewTransaction, type TransactionPreview, type TransactionPreviewRequest } from '../data/previewTransaction';
import type { PrepareIcon } from '../data/simulationAssets';
import { signingQueryContext } from './SigningQueryProvider';

/** A message signing request. Its RPC URL is used only to verify a Permit2 deployment. */
export type SigningMessage = {
  address: string;
  chainId: ChainId;
  message: string;
  method: string;
  previewId: string;
  rpcUrl: string;
};

/** The unsigned transaction and preview ID for one signing request. */
export type SigningTransaction = TransactionPreviewRequest & { previewId: string };

/** Each new request has its own preview ID, even when its payload matches an earlier request. */
export type SigningRequest = SigningTransaction | SigningMessage;

function previewKey(previewId: string, currency: NativeCurrencyKey): readonly unknown[] {
  return ['signingPreview', previewId, currency];
}

function selectRevert(preview: TransactionPreview): true | undefined {
  return 'failed' in preview ? preview.failed : undefined;
}

/**
 * Updates the signing controls only when the transaction reverts.
 */
export function useTransactionReverted(previewId: string, currency: NativeCurrencyKey): boolean {
  const { data } = useQuery({
    context: signingQueryContext,
    queryKey: previewKey(previewId, currency),
    enabled: false,
    select: selectRevert,
  });

  return data === true;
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
    queryKey: previewKey(request.previewId, currency),
    queryFn: ({ queryKey, signal }) =>
      previewTransaction(request, currency, prepareIcon, preview => client.setQueryData(queryKey, preview), signal),
  });
}
