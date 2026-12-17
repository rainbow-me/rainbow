import { createContext, useContext, type ComponentType } from 'react';

// Only runtime-specific fee, review and lifecycle components vary; the screen layout is shared.
export interface SwapScreenComponents {
  BottomPanel: ComponentType;
  QuoteDetails: ComponentType;
  NavbarAccessory?: ComponentType;
  Observers?: ComponentType;
}
const SwapScreenContext = createContext<SwapScreenComponents | undefined>(undefined);
export const SwapScreenComponentsProvider = SwapScreenContext.Provider;
export function useSwapScreenComponents() {
  const components = useContext(SwapScreenContext);
  if (!components) throw new Error('Swap screen components require a SwapProvider');
  return components;
}
