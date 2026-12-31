import { NativeModules, Platform } from 'react-native';

import { type ApplePayPayment } from './rampDeviceClient';

export const APPLE_PAY_MERCHANT_ID = 'merchant.me.rainbow';
export const APPLE_PAY_COUNTRY_CODE = 'US';
export const APPLE_PAY_CURRENCY_CODE = 'USD';

export const applePay: {
  canMakePayments(): Promise<boolean>;
  presentPayment(merchantId: string, amount: string, countryCode: string, currencyCode: string): Promise<ApplePayPayment | null>;
  completeAuthorization(success: boolean): void;
} = NativeModules.RainbowApplePay;

export function canMakeApplePayPayments(): Promise<boolean> {
  if (Platform.OS !== 'ios' || !applePay) return Promise.resolve(false);
  return applePay.canMakePayments();
}
