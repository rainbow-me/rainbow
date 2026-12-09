import { describe, expect, it } from 'vitest';

import { hasDisplayablePrice } from './hasDisplayablePrice';

describe('hasDisplayablePrice', () => {
  it.each([
    [0, false],
    ['0', false],
    ['0.00', false],
    [undefined, false],
    [null, false],
    ['', false],
    ['NaN', false],
    [-1, false],
    ['207.86', true],
    [0.0001, true],
  ])('%p → %p', (price, expected) => {
    expect(hasDisplayablePrice(price)).toBe(expected);
  });
});
