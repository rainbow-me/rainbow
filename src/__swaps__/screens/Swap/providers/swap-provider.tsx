import React, { type ReactNode } from 'react';

import { EvmSwapObservers, EvmSwapQuoteDetails, SwapSettings } from '../components/EvmSwapScreenDetails';
import { SwapBottomPanel } from '../components/SwapBottomPanel';
import { EvmSwapProvider } from './evm-swap-provider';
import { SwapScreenComponentsProvider } from './swap-screen-context';

const EVM_SCREEN_COMPONENTS = {
  BottomPanel: SwapBottomPanel,
  QuoteDetails: EvmSwapQuoteDetails,
  NavbarAccessory: SwapSettings,
  Observers: EvmSwapObservers,
};
export function SwapProvider({ children }: { children: ReactNode }) {
  return (
    <EvmSwapProvider>
      <SwapScreenComponentsProvider value={EVM_SCREEN_COMPONENTS}>{children}</SwapScreenComponentsProvider>
    </EvmSwapProvider>
  );
}
