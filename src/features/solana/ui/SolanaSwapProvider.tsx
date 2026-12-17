import React, { createContext, useContext, type ReactNode } from 'react';

import { SwapContextProvider } from '@/__swaps__/screens/Swap/providers/swap-context';
import { type SolanaSwapSelection } from '@/features/solana/data/swapSelection';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';

import { useSolanaSwapController } from './useSolanaSwapController';

const SolanaSwapContext = createContext<ReturnType<typeof useSolanaSwapController> | undefined>(undefined);

export function SolanaSwapProvider({ children, selection }: { children: ReactNode; selection: SolanaSwapSelection }) {
  const currency = userAssetsStoreManager(state => state.currency);
  const controller = useSolanaSwapController(selection, currency);
  return (
    <SolanaSwapContext.Provider value={controller}>
      <SwapContextProvider value={controller}>{children}</SwapContextProvider>
    </SolanaSwapContext.Provider>
  );
}

export function useSolanaSwapContext() {
  const context = useContext(SolanaSwapContext);
  if (context === undefined) throw new Error('useSolanaSwapContext must be used within a SolanaSwapProvider');
  return context;
}
