import React, { type ReactNode } from 'react';

import { type SolanaSwapSelection } from '@/features/solana/data/swapSelection';
import { SolanaSwapBottomPanel, SolanaSwapQuoteDetails } from '@/features/solana/ui/SolanaSwapPanels';
import { SolanaSwapProvider } from '@/features/solana/ui/SolanaSwapProvider';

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
const SDK_SCREEN_COMPONENTS = { BottomPanel: SolanaSwapBottomPanel, QuoteDetails: SolanaSwapQuoteDetails };
export function SwapProvider({ children, selection }: { children: ReactNode; selection?: SolanaSwapSelection }) {
  if (selection)
    return (
      <SolanaSwapProvider key={selection.accountKey} selection={selection}>
        <SwapScreenComponentsProvider value={SDK_SCREEN_COMPONENTS}>{children}</SwapScreenComponentsProvider>
      </SolanaSwapProvider>
    );
  return (
    <EvmSwapProvider>
      <SwapScreenComponentsProvider value={EVM_SCREEN_COMPONENTS}>{children}</SwapScreenComponentsProvider>
    </EvmSwapProvider>
  );
}
