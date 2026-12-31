import { useCallback, useEffect, useState } from 'react';

import { useIsFocused } from '@react-navigation/native';

import { useHyperliquidAccountStore } from '@/features/perps/stores/hyperliquidAccountStore';

/**
 * Wraps an action that depends on the Hyperliquid account, which reads as empty until it loads.
 * Called before then, the action runs when the account loads or fails to, unless the user has left the screen.
 */
export function useOnceAccountLoaded(action: () => void): () => void {
  const isFocused = useIsFocused();
  // `isError` stays true while a failed load is retried
  const isLoading = useHyperliquidAccountStore(state => !state.getData() && (state.getStatus('isLoading') || !state.getStatus('isError')));
  const [isWaiting, setIsWaiting] = useState(false);

  useEffect(() => {
    if (!isWaiting) return;
    if (!isFocused) {
      setIsWaiting(false);
    } else if (!isLoading) {
      setIsWaiting(false);
      action();
    }
  }, [action, isFocused, isLoading, isWaiting]);

  return useCallback(() => {
    if (isLoading) setIsWaiting(true);
    else action();
  }, [action, isLoading]);
}
