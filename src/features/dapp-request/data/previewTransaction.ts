import type { NativeCurrencyKey } from '@/features/currency/types';
import type { BackendNetwork, ChainId } from '@/features/network/types/backendNetworks';
import { simulateTransaction } from '@/features/simulation/simulation';

import { getSimulationTransaction } from '../utils/requestPayload';
import { SimulationAssets, type PrepareIcon, type SimulationRow } from './simulationAssets';

export type TransactionPreviewRequest = {
  address: string;
  chainId: ChainId;
  transaction?: Record<string, unknown>;
  nativeCurrency: BackendNetwork['nativeAsset'];
  rpcUrl: string;
};

const MAX_REVEAL_WAIT_MS = 300;

export type TransactionPreview = { rows: SimulationRow[] } | { failed: true };

/**
 * If metadata is still loading 300 ms after simulation completes, onRevealDeadline receives
 * the rows early. They continue to update until enrichment finishes or the request is cancelled.
 */
export async function previewTransaction(
  request: TransactionPreviewRequest,
  currency: NativeCurrencyKey,
  prepareIcon: PrepareIcon,
  onRevealDeadline: (preview: TransactionPreview) => void,
  signal?: AbortSignal
): Promise<TransactionPreview> {
  const { chainId, nativeCurrency, rpcUrl } = request;
  const transaction = getSimulationTransaction(request.transaction, request.address, chainId);
  const enrichment = new AbortController();
  const assets = new SimulationAssets({
    account: transaction.from,
    chainId,
    native: nativeCurrency,
    currency,
    prepareIcon,
    signal: enrichment.signal,
  });
  const cancel = (): void => enrichment.abort();
  signal?.addEventListener('abort', cancel);

  let revealTimer: ReturnType<typeof setTimeout> | undefined;
  let ready: Promise<void> | undefined;
  try {
    const result = await simulateTransaction({
      transaction,
      nativeCurrency,
      rpcUrl,
      signal,
      onAssetsDiscovered(discovered) {
        ready = assets.prepare(discovered);
      },
    });

    if (result.status === 'reverted') return { failed: true };

    const preview = { rows: assets.rowsFor(result.effects) };
    if (ready && preview.rows.length) {
      revealTimer = setTimeout(() => {
        if (!enrichment.signal.aborted) onRevealDeadline(preview);
      }, MAX_REVEAL_WAIT_MS);
      await ready;
    }

    return preview;
  } finally {
    clearTimeout(revealTimer);
    signal?.removeEventListener('abort', cancel);
    enrichment.abort();
  }
}
