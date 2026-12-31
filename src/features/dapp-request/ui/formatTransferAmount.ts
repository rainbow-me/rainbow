import BigNumber from 'bignumber.js';

import { supportedCurrencies } from '@/features/currency/supportedCurrencies';
import type { NativeCurrencyKey } from '@/features/currency/types';

/**
 * Rounds to the precision of the quoted currency. Without a price, keeps
 * three decimal places, or three significant digits for amounts below one.
 */
export function formatTransferAmount(value: string, currency: NativeCurrencyKey, price?: string): string {
  const amount = new BigNumber(value);
  const unitPrice = Number(price);
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
    return (amount.lt(1) ? amount.precision(3) : amount.decimalPlaces(3)).toFormat();
  }

  const currencyDecimals = Math.min(supportedCurrencies[currency].decimals, 6);
  const tokenDecimals = Math.max(0, Math.ceil(Math.log10(unitPrice)) + currencyDecimals);
  const rounded = amount.decimalPlaces(tokenDecimals);
  return (rounded.isZero() ? amount.precision(1) : rounded).toFormat();
}
