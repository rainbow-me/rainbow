import type { NativeCurrencyKey } from '@/features/currency/types';
import type { ChainId } from '@/features/network/types/backendNetworks';
import { metadataPOSTClient } from '@/graphql';
import {
  TransactionErrorType,
  type SigningMessageAssetFragment,
  type TransactionScanResultType,
} from '@/graphql/__generated__/metadataPOST';

/** A message and its signer. The domain identifies the requesting dapp, not the EIP-712 signing domain. */
export type MessageScanRequest = { address: string; chainId: ChainId; method: string; message: string; domain: string };

/** The scanner supplies raw asset quantities and a total value, not a unit price. */
export type MessageEffect = {
  eventType: 'approve' | 'send' | 'receive';
  asset: SigningMessageAssetFragment;
  amount: string;
  valueInCurrency?: number;
};

/** Null means no effects could be established; an empty list means the scanner reported none. */
export type MessageScan = { scan?: TransactionScanResultType } & ({ rows: MessageEffect[] | null } | { failed: true });

/**
 * Retains the risk verdict even when the scanner cannot simulate effects.
 */
export async function scanMessage(request: MessageScanRequest, currency: NativeCurrencyKey, signal?: AbortSignal): Promise<MessageScan> {
  if (!request.address || !request.chainId || !request.message) return { rows: null };

  const response = await metadataPOSTClient.simulateMessage(
    {
      address: request.address,
      chainId: request.chainId,
      currency,
      domain: request.domain,
      message: { method: request.method, params: [request.message] },
    },
    { signal, throwOnErrorsWithoutData: true }
  );

  const { simulation, error, scanning } = response?.simulateMessage ?? {};
  const scan = scanning?.result;
  if (error?.type === TransactionErrorType.Unsupported) return { rows: null, scan };
  if (error) return { failed: true, scan };
  if (!simulation) return { rows: null, scan };

  const rows: MessageEffect[] = [];

  for (const grant of simulation.approvals ?? []) {
    if (grant) rows.push({ eventType: 'approve', asset: grant.asset, amount: grant.quantityAllowed });
  }
  for (const change of simulation.out ?? []) {
    if (change) rows.push({ eventType: 'send', asset: change.asset, amount: change.quantity, valueInCurrency: change.price });
  }
  for (const change of simulation.in ?? []) {
    if (change) rows.push({ eventType: 'receive', asset: change.asset, amount: change.quantity, valueInCurrency: change.price });
  }

  const measured = rows.length > 0 || (simulation.approvals?.length === 0 && simulation.out?.length === 0 && simulation.in?.length === 0);
  return { rows: measured ? rows : null, scan };
}
