import { type PolymarketPosition } from '@/features/polymarket/types';

export const PositionAction = {
  CLEAR: 'clear',
  CASH_OUT: 'cash_out',
  CLAIM: 'claim',
} as const;

type PositionAction = (typeof PositionAction)[keyof typeof PositionAction];

/**
 * A redeemable share can pay less than a dollar. Only positions with no
 * payout are cleared without crediting the balance.
 */
export function getPositionAction(position: Pick<PolymarketPosition, 'redeemable' | 'currentValue'>): PositionAction {
  if (!position.redeemable) return PositionAction.CASH_OUT;
  return position.currentValue > 0 ? PositionAction.CLAIM : PositionAction.CLEAR;
}

/**
 * Only full and zero payouts have a binary result. An open position or a
 * fractional settlement gets neither a win nor a loss badge.
 */
export function getPositionResult(position: PolymarketPosition): 'won' | 'lost' | undefined {
  if (!position.redeemable) return undefined;
  if (position.currentValue === 0) return 'lost';
  if (position.currentValue === position.size) return 'won';
  return undefined;
}
