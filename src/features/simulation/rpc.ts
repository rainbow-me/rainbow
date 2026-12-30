import * as RpcTransport from 'ox/RpcTransport';

import { time } from '@/framework/core/utils/time';

const SIMULATION_TIMEOUT_MS = time.seconds(10);

/**
 * Runs read-only preview work under one deadline and cancels outstanding RPCs when the request ends.
 */
export async function withSimulationRpc<T>(
  rpcUrl: string,
  signal: AbortSignal | undefined,
  run: (rpc: RpcTransport.Http) => Promise<T>
): Promise<T> {
  if (signal?.aborted) throw new Error('Simulation cancelled');

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, SIMULATION_TIMEOUT_MS);

  try {
    const rpc = RpcTransport.fromHttp(rpcUrl, { timeout: 0, fetchOptions: { signal: controller.signal } });
    return await run(rpc);
  } finally {
    controller.abort();
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
