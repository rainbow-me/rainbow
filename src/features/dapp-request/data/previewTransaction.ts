import { isAddress, isHex } from 'viem';

import type { NativeCurrencyKey } from '@/features/currency/types';
import type { BackendNetwork, ChainId } from '@/features/network/types/backendNetworks';
import { simulateTransaction } from '@/features/simulation/simulation';
import { TransactionErrorType, type Transaction } from '@/graphql/__generated__/metadataPOST';

import { prepareSimulationAssets, revealSimulationRows, type PrepareIcon, type SimulationRow } from './simulationAssets';

export type TransactionPreviewRequest = {
  address: string;
  chainId: ChainId;
  transaction: Partial<Transaction>;
  nativeCurrency: BackendNetwork['nativeAsset'];
  rpcUrl: string;
};

type TransactionPreview = { rows: SimulationRow[] } | { simulationError: TransactionErrorType };

/**
 * Simulates on the signing RPC. Discovery starts optional enrichment; cancellation,
 * reverts and the one-time reveal all release its remaining work.
 */
export async function previewTransaction(
  request: TransactionPreviewRequest,
  currency: NativeCurrencyKey,
  prepareIcon: PrepareIcon,
  signal?: AbortSignal
): Promise<TransactionPreview> {
  const { address, chainId, transaction, nativeCurrency, rpcUrl } = request;
  const from = transaction.from ?? address;
  const to = transaction.to;
  const data = transaction.data || '0x';

  if (!isAddress(from, { strict: false }) || (to != null && !isAddress(to, { strict: false })) || !isHex(data)) {
    throw new Error('Invalid transaction for simulation');
  }

  const enrichment = new AbortController();
  const cancel = (): void => enrichment.abort();
  signal?.addEventListener('abort', cancel);

  let prepared: ReturnType<typeof prepareSimulationAssets> | undefined;
  try {
    const result = await simulateTransaction({
      transaction: { from, to, data, value: BigInt(transaction.value || '0') },
      nativeCurrency,
      rpcUrl,
      signal,
      onAssetsDiscovered(assets) {
        prepared = prepareSimulationAssets({
          assets,
          chainId,
          account: from,
          native: nativeCurrency,
          currency,
          prepareIcon,
          signal: enrichment.signal,
        });
      },
    });

    if (result.status === 'reverted') return { simulationError: TransactionErrorType.Revert };

    const rows = await revealSimulationRows(result.effects, prepared);
    return { rows };
  } finally {
    signal?.removeEventListener('abort', cancel);
    enrichment.abort();
  }
}
