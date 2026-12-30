import { type OpenPositionPrerequisite } from '@/features/perps/hooks/useOpenPositionPrerequisite';

export type TradePerpDestination = { type: 'position' } | { type: 'funding'; funding: OpenPositionPrerequisite } | { type: 'new_position' };

/** An existing position comes first: its margin can leave the wallet with no free perps balance */
export function getTradePerpDestination(hasPosition: boolean, funding: OpenPositionPrerequisite | undefined): TradePerpDestination {
  if (hasPosition) return { type: 'position' };
  if (funding) return { type: 'funding', funding };
  return { type: 'new_position' };
}
