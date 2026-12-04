import { TransactionScanResultType } from '@/graphql/__generated__/metadataPOST';

import type { SimulationCardStatus } from '../components/RequestSimulationCard';
import type { MessageScan } from '../data/scanMessage';

/**
 * A local allowance can appear before the scan finishes. An explicit scanner
 * warning or failure takes precedence over that allowance.
 */
export function getMessageCardStatus(result: MessageScan | undefined, hasApproval: boolean, pending: boolean): SimulationCardStatus {
  if (result?.scan && result.scan !== TransactionScanResultType.Ok) return result.scan;
  if (result && 'failed' in result) return 'failed';
  if (hasApproval) return 'approval';
  if (pending) return 'loading';
  if (!result?.rows) return 'unavailable';
  return result.rows.length ? 'result' : 'empty';
}
