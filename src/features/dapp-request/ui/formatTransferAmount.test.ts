import { describe, expect, it } from 'vitest';

import { formatTransferAmount } from './formatTransferAmount';

describe('formatTransferAmount', () => {
  it('retains the quoted value to the selected currency’s display precision', () => {
    const amount = '12.34567895432';
    expect(formatTransferAmount(amount, 'USD', '4000')).toBe('12.345679');
    expect(formatTransferAmount(amount, 'JPY', '4000')).toBe('12.3457');
    expect(formatTransferAmount(amount, 'ETH', '1')).toBe('12.345679');
  });

  it('keeps the integer exact and positive transfers visible, with or without a quote', () => {
    const amount = '9007199254740993.123456789';
    expect(formatTransferAmount(amount, 'USD', '1')).toBe('9,007,199,254,740,993.12');
    expect(formatTransferAmount(amount, 'USD')).toBe('9,007,199,254,740,993.123');

    const dust = '0.000000000000000001234';
    expect(formatTransferAmount(dust, 'USD', '1')).toBe('0.000000000000000001');
    expect(formatTransferAmount(dust, 'USD')).toBe('0.00000000000000000123');
  });
});
