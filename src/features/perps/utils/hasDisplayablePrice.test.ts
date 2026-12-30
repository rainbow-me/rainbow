import { describe, expect, it } from 'vitest';

import { hasDisplayablePrice } from './hasDisplayablePrice';

describe('hasDisplayablePrice', () => {
  it.each([
    [0, false],
    ['0', false],
    [undefined, false],
    ['NaN', false],
    ['207.86', true],
  ])('%p → %p', (price, expected) => {
    expect(hasDisplayablePrice(price)).toBe(expected);
  });
});
