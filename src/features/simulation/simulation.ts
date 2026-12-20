import type { Address } from 'ox/Address';
import type { Rpc as BlockOverrides } from 'ox/BlockOverrides';
import * as Hex from 'ox/Hex';
import type * as RpcTransport from 'ox/RpcTransport';
import * as TransactionRequest from 'ox/TransactionRequest';

import { decodeReaderResult, encodeReaderBatches, type ContractQuery, type ContractResult } from './internal/contractReader';
import { collectWalletActivity, getDiscoveredAssets } from './internal/transactionLogs';
import { readWalletChanges } from './internal/walletChanges';
import { verifyPermit2 } from './permit2';
import { withSimulationRpc } from './rpc';
import type { DiscoveredAssets, NativeAsset, Simulation, SimulationTransaction } from './types';

type SimulationContext = { rpc: RpcTransport.Http; blockHash: Hex.Hex; blockOverrides?: BlockOverrides };

const EMPTY_CONTRACT_RESULT: ContractResult[] = [];

/**
 * Executes an unsigned transaction and describes its effects on the sender.
 *
 * Requires eth_simulateV1. Discovery and measurements share one parent block;
 * original execution always precedes probes. Native changes exclude fees.
 * Returns interpreted actions, exact display quantities, and prepared asset labels.
 * Failed balance or permission reads produce unavailable effects; RPC failures reject.
 */
export async function simulateTransaction({
  transaction,
  rpcUrl,
  nativeAsset,
  onAssetsDiscovered,
  signal,
}: {
  transaction: SimulationTransaction;
  rpcUrl: string;
  nativeAsset: NativeAsset;
  /** Reports asset identities as soon as the discovery execution succeeds. */
  onAssetsDiscovered?: (assets: DiscoveredAssets) => void;
  signal?: AbortSignal;
}): Promise<Simulation> {
  return withSimulationRpc(rpcUrl, signal, async rpc => {
    const wallet = transaction.from;
    const call = TransactionRequest.toRpc(transaction);
    const parent = await rpc.request({ method: 'eth_getBlockByNumber', params: ['latest', false] });

    if (!parent?.hash) throw new Error('Simulation could not select a parent block');

    const blockHash = parent.hash;
    const block = await executeCalls({ rpc, blockHash }, [call], true);
    const [execution] = block.calls;

    if (!execution) throw new Error('Simulation omitted the transaction result');

    const gasUsed = Hex.toBigInt(execution.gasUsed);

    if (didExecutionRevert(execution.status)) {
      return {
        status: 'reverted',
        blockHash,
        gasUsed,
        data: execution.error?.data ?? execution.returnData,
        message: execution.error?.message ?? 'Transaction reverted',
      };
    }

    const activity = collectWalletActivity(execution.logs ?? [], transaction, nativeAsset, [call]);
    onAssetsDiscovered?.(getDiscoveredAssets(activity));

    const context = { rpc, blockHash, blockOverrides: { time: block.timestamp } };
    const effects = await readWalletChanges(activity, wallet, nativeAsset, async queries => {
      const hasPermit2Activity = activity.tokens.some(token => token.permit2);
      const [before, after, verified] = await Promise.all([
        readContracts(context, wallet, queries.before),
        readContracts(context, wallet, queries.after, call),
        hasPermit2Activity ? verifyPermit2(rpc, transaction.chainId, blockHash) : true,
      ]);
      if (!verified) throw new Error('Unrecognized Permit2 implementation at the simulated block');

      return { before, after, timestamp: Hex.toBigInt(block.timestamp) };
    });

    return { status: 'success', blockHash, gasUsed, effects };
  });
}

// ============ Execution ====================================================== //

async function executeCalls(
  { rpc, blockHash, blockOverrides }: SimulationContext,
  calls: readonly TransactionRequest.Rpc[],
  traceTransfers = false
) {
  const blocks = await rpc.request({
    method: 'eth_simulateV1',
    params: [{ blockStateCalls: [{ calls, blockOverrides }], traceTransfers, validation: false }, blockHash],
  });

  const [block] = blocks;
  if (blocks.length !== 1 || block?.calls?.length !== calls.length) throw new Error('Simulation returned an incomplete execution');
  if (blockOverrides?.time !== undefined && block.timestamp !== blockOverrides.time) {
    throw new Error('Simulation returned a different block timestamp');
  }

  return { calls: block.calls, timestamp: block.timestamp };
}

/**
 * Initial probes run separately. Final probes must follow the original
 * transaction because even a reverted creation advances the sender's nonce.
 */
async function readContracts(
  context: SimulationContext,
  from: Address,
  queries: readonly ContractQuery[],
  transaction?: TransactionRequest.Rpc
): Promise<readonly ContractResult[]> {
  if (queries.length === 0) return EMPTY_CONTRACT_RESULT;

  const batches = encodeReaderBatches(queries);
  const requests: TransactionRequest.Rpc[] = transaction ? [transaction] : [];
  const firstReaderIndex = requests.length;

  for (const { data } of batches) {
    requests.push(TransactionRequest.toRpc({ from, data }));
  }

  const { calls } = await executeCalls(context, requests);
  if (transaction && didExecutionRevert(calls[0]?.status)) {
    throw new Error('Transaction reverted during simulation measurement');
  }

  return batches.flatMap(({ queryCount }, index) => {
    const read = calls[firstReaderIndex + index];
    if (!read) throw new Error('Simulation omitted the read result');

    return decodeReaderResult(read.error?.data ?? read.returnData, queryCount);
  });
}

function didExecutionRevert(status: string | undefined): boolean {
  return status !== '0x1';
}
