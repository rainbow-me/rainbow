import { createDefaultRpcTransport, createSolanaRpcFromTransport } from '@solana/rpc';

import { time } from '@/framework/core/utils/time';

const SOLANA_RPC_TIMEOUT_MS = time.seconds(15);

/** Android fetch has no default timeout, and a stalled request would hold the swap execution lock until restart. */
export function createSolanaRpcWithTimeout(url: string) {
  const transport = createDefaultRpcTransport({ url });

  return createSolanaRpcFromTransport(async <TResponse>(config: Parameters<typeof transport>[0]) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    let didTimeOut = false;
    const timeout = setTimeout(() => {
      didTimeOut = true;
      abort();
    }, SOLANA_RPC_TIMEOUT_MS);
    if (config.signal?.aborted) abort();
    else config.signal?.addEventListener('abort', abort, { once: true });

    try {
      return await transport<TResponse>({ ...config, signal: controller.signal });
    } catch (error) {
      if (didTimeOut) throw new Error('The Solana network took too long to respond. Try again.');
      throw error;
    } finally {
      clearTimeout(timeout);
      config.signal?.removeEventListener('abort', abort);
    }
  });
}
