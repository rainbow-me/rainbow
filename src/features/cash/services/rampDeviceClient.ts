import DeviceInfo from 'react-native-device-info';
import { z } from 'zod';

import { parseResponse } from '@/framework/data/http/parseResponse';

import { getCashPlatformClient } from './cashPlatformClient';

/**
 * Ramp endpoints that identify the user by device rather than by a Cash account. The backend
 * resolves the user from `x-device-id`, so every request carries it next to the platform API key.
 */

const APPLE_PAY = 'PAYMENT_METHOD_APPLE_PAY';

const decimalAmountSchema = z.string().regex(/^\d+(\.\d+)?$/);

const estimatesResponseSchema = z.object({
  buy: z.object({ estimates: z.array(z.object({ paymentMethod: z.string() }).passthrough()) }),
});

const applePayEstimateSchema = z.object({
  cryptoAmount: z.object({ amount: decimalAmountSchema, asset: z.literal('CRYPTO_ASSET_USDC') }),
});

/**
 * Returns the USDC amount the backend estimates `walletAddress` receives on Base when it pays
 * `amount` USD with Apple Pay. The estimate is indicative; fees are already deducted.
 *
 * @param amount USD amount as a decimal string with at most 2 decimals, e.g. `"50.00"`.
 */
export async function estimateApplePayBuy(
  { amount, walletAddress }: { amount: string; walletAddress: string },
  abortController: AbortController | null
): Promise<string> {
  const client = getCashPlatformClient();
  const { data } = await client.post(
    '/ramp/orders/estimate-fees',
    { walletAddress, buy: { from: { amount, currency: 'USD' }, to: 'CRYPTO_ASSET_USDC', network: 'NETWORK_BASE' } },
    { abortController, headers: { ...client.opts.headers, 'x-device-id': await DeviceInfo.getUniqueId() } }
  );

  const { estimates } = parseResponse(estimatesResponseSchema, data, 'estimateApplePayBuy').buy;
  const applePayEstimate = estimates.find(estimate => estimate.paymentMethod === APPLE_PAY);
  if (!applePayEstimate) throw new Error('estimateApplePayBuy: response has no Apple Pay estimate');

  return parseResponse(applePayEstimateSchema, applePayEstimate, 'estimateApplePayBuy').cryptoAmount.amount;
}
