import type { Address } from 'ox/Address';
import * as Hex from 'ox/Hex';
import * as RpcTransport from 'ox/RpcTransport';
import * as TransactionRequest from 'ox/TransactionRequest';

import { time } from '@/framework/core/utils/time';

import { createReaderCall, decodeReaderResult, type ContractQuery, type ContractResult } from './internal/contractReader';
import { collectWalletActivity, getDiscoveredAssets } from './internal/transactionLogs';
import { readWalletChanges } from './internal/walletChanges';
import type { DiscoveredAssets, NativeCurrency, Simulation, SimulationTransaction } from './types';

type SimulationContext = { rpc: RpcTransport.Http; blockHash: Hex.Hex };

const SIMULATION_TIMEOUT_MS = time.seconds(10);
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
  nativeCurrency,
  onAssetsDiscovered,
  signal,
}: {
  transaction: SimulationTransaction;
  rpcUrl: string;
  nativeCurrency: NativeCurrency;
  /** Reports asset identities as soon as the discovery execution succeeds. */
  onAssetsDiscovered?: (assets: DiscoveredAssets) => void;
  signal?: AbortSignal;
}): Promise<Simulation> {
  return withSimulationClient(rpcUrl, signal, async rpc => {
    const wallet = transaction.from;
    const call = TransactionRequest.toRpc(transaction);
    const parent = await rpc.request({ method: 'eth_getBlockByNumber', params: ['latest', false] });

    if (!parent?.hash) throw new Error('Simulation could not select a parent block');

    const blockHash = parent.hash;
    const context = { rpc, blockHash };
    const [execution] = await executeCalls(context, [call], true);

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

    const activity = collectWalletActivity(execution.logs ?? [], wallet);
    onAssetsDiscovered?.(getDiscoveredAssets(activity));

    const effects = await readWalletChanges(activity, wallet, nativeCurrency, async queries => {
      const [before, after] = await Promise.all([
        readContracts(context, wallet, queries.before),
        readContracts(context, wallet, queries.after, call),
      ]);
      return { before, after };
    });

    return { status: 'success', blockHash, gasUsed, effects };
  });
}

// ============ Execution ====================================================== //

async function executeCalls({ rpc, blockHash }: SimulationContext, calls: readonly TransactionRequest.Rpc[], traceTransfers = false) {
  const blocks = await rpc.request({
    method: 'eth_simulateV1',
    params: [{ blockStateCalls: [{ calls }], traceTransfers, validation: false }, blockHash],
  });

  const results = blocks[0]?.calls;
  const valid = blocks.length === 1 && results?.length === calls.length;

  if (!valid) throw new Error('Simulation returned an incomplete execution');

  return results;
}

/**
 * Initial probes run alone; final probes run after the unchanged transaction.
 */
async function readContracts(
  context: SimulationContext,
  from: Address,
  queries: readonly ContractQuery[],
  transaction?: TransactionRequest.Rpc
): Promise<readonly ContractResult[]> {
  if (queries.length === 0) return EMPTY_CONTRACT_RESULT;

  const reader = TransactionRequest.toRpc(createReaderCall(from, queries));
  const results = await executeCalls(context, transaction ? [transaction, reader] : [reader]);

  if (transaction && didExecutionRevert(results[0]?.status)) {
    throw new Error('Transaction reverted during simulation measurement');
  }

  const read = results[results.length - 1];
  if (!read) throw new Error('Simulation omitted the read result');

  return decodeReaderResult(read.error?.data ?? read.returnData, queries.length);
}

// ============ Client Lifetime ================================================ //

async function withSimulationClient(
  rpcUrl: string,
  signal: AbortSignal | undefined,
  simulate: (rpc: RpcTransport.Http) => Promise<Simulation>
): Promise<Simulation> {
  if (signal?.aborted) throw new Error('Simulation cancelled');

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, SIMULATION_TIMEOUT_MS);

  try {
    const rpc = RpcTransport.fromHttp(rpcUrl, { timeout: 0, fetchOptions: { signal: controller.signal } });
    return await simulate(rpc);
  } finally {
    controller.abort();
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

function didExecutionRevert(status: string | undefined): boolean {
  return status !== '0x1';
}
