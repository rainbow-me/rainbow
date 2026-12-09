import { describe, expect, it } from 'vitest';

import { getPerpInfoText } from '@/features/perps/utils/perpInfoText';

const full = { tokenName: 'NVIDIA', underlying: 'NVIDIA Corporation', maxLeverage: 20 };

describe('getPerpInfoText', () => {
  it('fills every value and emphasizes it', () => {
    expect(getPerpInfoText(full)).toEqual([
      { text: 'The ', emphasized: false },
      { text: 'NVIDIA', emphasized: true },
      { text: ' perp is a contract that tracks the price of ', emphasized: false },
      { text: 'NVIDIA Corporation', emphasized: true },
      { text: '.\n\nIt lets you trade that price in either direction, long or short, with up to ', emphasized: false },
      { text: '20x', emphasized: true },
      { text: ' leverage, without owning ', emphasized: false },
      { text: 'NVIDIA Corporation', emphasized: true },
      { text: ' itself, and it never expires. It trades on ', emphasized: false },
      { text: 'Hyperliquid', emphasized: true },
      { text: '.', emphasized: false },
    ]);
  });

  it.each([
    ['token name', { tokenName: undefined }],
    ['token name empty', { tokenName: '' }],
    ['underlying', { underlying: undefined }],
    ['max leverage 0', { maxLeverage: 0 }],
    ['max leverage NaN', { maxLeverage: NaN }],
  ])('is hidden without a %s', (_, override) => {
    expect(getPerpInfoText({ ...full, ...override })).toBeUndefined();
  });
});
