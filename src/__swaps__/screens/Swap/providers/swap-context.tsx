import { createContext, useContext } from 'react';

import { type SwapContextValue } from './swap-provider';

const SwapContext = createContext<SwapContextValue | undefined>(undefined);
export const SwapContextProvider = SwapContext.Provider;

export function useSwapContext(): SwapContextValue {
  const context = useContext(SwapContext);
  if (context === undefined) throw new Error('useSwapContext must be used within a SwapProvider');
  return context;
}
