import BigNumber from 'bignumber.js';

import { supportedCurrencies } from '@/features/currency/supportedCurrencies';
import type { NativeCurrencyKey } from '@/features/currency/types';

/**
 * Formats a fungible transfer to the precision of its quoted value in the display currency.
 * Without a quote, keeps three fractional places or three significant digits below one.
 */
export function formatTransferAmount(value: string, currency: NativeCurrencyKey, price?: string): string {
  const amount = new BigNumber(value);
  if (!price) return (amount.lt(1) ? amount.precision(3) : amount.decimalPlaces(3)).toFormat();

  const currencyDecimals = Math.min(supportedCurrencies[currency].decimals, 6);
  const tokenDecimals = Math.max(0, Math.ceil(Math.log10(Number(price))) + currencyDecimals);
  const rounded = amount.decimalPlaces(tokenDecimals);
  return (rounded.isZero() ? amount.precision(1) : rounded).toFormat();
}
