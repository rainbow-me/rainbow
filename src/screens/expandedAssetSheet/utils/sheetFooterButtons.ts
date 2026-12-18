export type SheetFooterButton = 'buy' | 'sell' | 'send' | 'buy_eth' | 'buy_asset' | 'trade_perp';

type SheetFooterButtonsInput = {
  isOwned: boolean;
  isTransferable: boolean;
  isTestnet: boolean;
  swapEnabled: boolean;
  /** Wallet has no swappable assets and fiat on-ramp is enabled, so buying starts with buying ETH */
  needsFunding: boolean;
  /** A tokenized stock whose linked perp market is listed */
  hasLinkedPerp: boolean;
};

export function getSheetFooterButtons({
  isOwned,
  isTransferable,
  isTestnet,
  swapEnabled,
  needsFunding,
  hasLinkedPerp,
}: SheetFooterButtonsInput): SheetFooterButton[] {
  if (isOwned) {
    const buttons: SheetFooterButton[] = swapEnabled && !isTestnet ? ['buy', 'sell'] : [];
    if (isTransferable) buttons.push('send');
    if (needsFunding) buttons.push('buy_eth');
    return buttons;
  }

  // A wallet that needs funding would reach the same funding step through Trade Perp, so it gets only the funding button
  if (needsFunding) return ['buy_eth'];
  const buttons: SheetFooterButton[] = [];
  if (swapEnabled) buttons.push(hasLinkedPerp ? 'buy' : 'buy_asset');
  if (hasLinkedPerp) buttons.push('trade_perp');
  return buttons;
}
