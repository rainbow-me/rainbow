import { useEffect, useState } from 'react';

import { type ChainId } from '@/features/network/types/backendNetworks';
import { logger, RainbowError } from '@/logger';
import { getNextNonce } from '@/state/nonces';

/**
 * Reads the next nonce for the transaction's Details card.
 */
export function useNonceForDisplay(address: string, chainId: ChainId): string | undefined {
  const [nonce, setNonce] = useState<string>();

  useEffect(() => {
    let active = true;
    getNextNonce({ address, chainId })
      .then(value => {
        if (active) setNonce(String(value));
      })
      .catch(error => logger.error(new RainbowError(`[useNonceForDisplay]: Failed to get nonce for display: ${error}`)));

    return () => {
      active = false;
    };
  }, [address, chainId]);

  return nonce;
}
