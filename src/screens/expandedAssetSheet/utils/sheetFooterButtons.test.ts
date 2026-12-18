import { describe, expect, test } from 'vitest';

import { getSheetFooterButtons, type SheetFooterButton } from './sheetFooterButtons';

const base = {
  isOwned: false,
  isTransferable: true,
  isTestnet: false,
  swapEnabled: true,
  needsFunding: false,
  hasLinkedPerp: false,
};

describe('getSheetFooterButtons', () => {
  test.each<[string, Partial<typeof base>, SheetFooterButton[]]>([
    ['owned', { isOwned: true }, ['buy', 'sell', 'send']],
    ['owned with a linked perp', { isOwned: true, hasLinkedPerp: true }, ['buy', 'sell', 'send']],
    ['owned on a testnet', { isOwned: true, isTestnet: true }, ['send']],
    ['owned, not transferable', { isOwned: true, isTransferable: false }, ['buy', 'sell']],
    ['not owned without a linked perp', {}, ['buy_asset']],
    ['not owned with a linked perp', { hasLinkedPerp: true }, ['buy', 'trade_perp']],
    ['not owned, swaps unavailable, with a linked perp', { swapEnabled: false, hasLinkedPerp: true }, ['trade_perp']],
    ['not owned, swaps unavailable', { swapEnabled: false }, []],
    ['not owned, needs funding', { needsFunding: true }, ['buy_eth']],
    ['not owned, needs funding, with a linked perp', { needsFunding: true, hasLinkedPerp: true }, ['buy_eth']],
  ])('%s', (_, input, expected) => {
    expect(getSheetFooterButtons({ ...base, ...input })).toEqual(expected);
  });
});
