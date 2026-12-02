import { isAddress, isHex } from 'viem';

import type { NativeCurrencyKey } from '@/features/currency/types';
import type { BackendNetwork, ChainId } from '@/features/network/types/backendNetworks';
import { simulateTransaction } from '@/features/simulation/simulation';

import { SimulationAssets, type PrepareIcon, type SimulationRow } from './simulationAssets';

export type TransactionPreviewRequest = {
  address: string;
  chainId: ChainId;
  transaction: { from?: string; to?: string | null; data?: string; value?: string };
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
  const { address, chainId, transaction, nativeCurrency, rpcUrl } = request;
  const to = transaction.to;
  const data = transaction.data || '0x';

  if (!isAddress(address, { strict: false }) || (to != null && !isAddress(to, { strict: false })) || !isHex(data)) {
    throw new Error('Invalid transaction for simulation');
  }
  if (transaction.from != null && transaction.from.toLowerCase() !== address.toLowerCase()) {
    throw new Error('Transaction sender does not match the signing account');
  }

  const assets = new SimulationAssets();
  const enrichment = new AbortController();
  const cancel = (): void => enrichment.abort();
  signal?.addEventListener('abort', cancel);

  let revealTimer: ReturnType<typeof setTimeout> | undefined;
  let ready: Promise<void> | undefined;
  try {
    const result = await simulateTransaction({
      transaction: { chainId, from: address, to, data, value: BigInt(transaction.value || '0') },
      nativeCurrency,
      rpcUrl,
      signal,
      onAssetsDiscovered(discovered) {
        ready = assets.prepare({
          assets: discovered,
          chainId,
          account: address,
          native: nativeCurrency,
          currency,
          prepareIcon,
          signal: enrichment.signal,
        });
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
