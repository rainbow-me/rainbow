import { useCallback, useRef, useState } from 'react';

import { type SolanaAddress } from '@/features/solana/core/address';
import { useSolanaBalancesAddress } from '@/features/solana/data/solanaBalancesStore';
import { enableSolanaAccount, getSolanaSource } from '@/features/wallet/data/enableSolanaAccount';
import { SolanaAuthenticationCancelled } from '@/features/wallet/data/solanaKeychain';
import { logger, RainbowError } from '@/logger';
import { useAccountAddress, useWalletsStore } from '@/state/wallets/walletsStore';

type SolanaEnablement =
  | { status: 'enabled'; address: SolanaAddress }
  | { status: 'failed' | 'inProgress' | 'ready' | 'unsupported'; address?: undefined };

/** Reports whether the selected account can use Solana, and enables it on request. */
export function useSolanaEnablement(): SolanaEnablement & { enable: () => Promise<void> } {
  const accountAddress = useAccountAddress();
  const solanaAddress = useSolanaBalancesAddress();
  const isSupported = useWalletsStore(canEnableSelectedAccount);
  // Scoped to the account it was started for, so switching accounts never shows another account's progress or failure.
  const [attempt, setAttempt] = useState<{ accountAddress: string; status: 'failed' | 'inProgress' }>();
  const isEnabling = useRef(false);

  const enable = useCallback(async () => {
    if (isEnabling.current) return;
    isEnabling.current = true;
    setAttempt({ accountAddress, status: 'inProgress' });
    try {
      await enableSolanaAccount();
      setAttempt(undefined);
    } catch (error) {
      if (error instanceof SolanaAuthenticationCancelled) {
        setAttempt(undefined);
        return;
      }
      logger.error(new RainbowError('[useSolanaEnablement]: Failed to enable Solana', error));
      setAttempt({ accountAddress, status: 'failed' });
    } finally {
      // eslint-disable-next-line require-atomic-updates -- only the attempt holding this lock reaches finally
      isEnabling.current = false;
    }
  }, [accountAddress]);

  if (solanaAddress) return { status: 'enabled', address: solanaAddress, enable };
  if (!isSupported) return { status: 'unsupported', enable };
  return { status: attempt?.accountAddress === accountAddress ? attempt.status : 'ready', enable };
}

function canEnableSelectedAccount(): boolean {
  try {
    getSolanaSource();
    return true;
  } catch {
    return false;
  }
}
