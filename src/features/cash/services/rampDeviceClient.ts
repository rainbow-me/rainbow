import { Buffer } from 'buffer';

import DeviceInfo from 'react-native-device-info';
import { z } from 'zod';

import { parseResponse } from '@/framework/data/http/parseResponse';
import { RainbowFetchError } from '@/framework/data/http/rainbowFetch';

import { getCashPlatformClient } from './cashPlatformClient';
import { getErrorServerTime, readingServerTime } from './rampClock';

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
  const { data } = await readingServerTime(
    client.post(
      '/ramp/orders/estimate-fees',
      { walletAddress, buy: { from: { amount, currency: 'USD' }, to: 'CRYPTO_ASSET_USDC', network: 'NETWORK_BASE' } },
      { abortController, headers: { ...client.opts.headers, 'x-device-id': await DeviceInfo.getUniqueId() } }
    )
  );

  const { estimates } = parseResponse(estimatesResponseSchema, data, 'estimateApplePayBuy').buy;
  const applePayEstimate = estimates.find(estimate => estimate.paymentMethod === APPLE_PAY);
  if (!applePayEstimate) throw new Error('estimateApplePayBuy: response has no Apple Pay estimate');

  return parseResponse(applePayEstimateSchema, applePayEstimate, 'estimateApplePayBuy').cryptoAmount.amount;
}

const orderStatus = z.enum(['ORDER_STATUS_PENDING', 'ORDER_STATUS_PROCESSING', 'ORDER_STATUS_COMPLETED', 'ORDER_STATUS_FAILED']);
const order = z.object({ id: z.string().uuid(), status: orderStatus });
const getOrderResponse = z.object({ order });

export type ApplePayPayment = {
  paymentData: string;
  transactionIdentifier: string;
  paymentMethod: { network: string; displayName: string; type?: string };
  billingContact: {
    givenName: string;
    familyName: string;
    addressLines: string[];
    country: string;
    countryCode: string;
    postalCode: string;
    locality: string;
    administrativeArea: string;
    subAdministrativeArea: string;
    subLocality: string;
  };
  shippingContact: { emailAddress: string };
};

type OrderStatus = z.infer<typeof orderStatus>;

const gatewayError = z.object({ code: z.number(), message: z.string() });

export type ApplePayOrder = { id: string; expireTime: string };

export async function createBuyOrder(
  { id, expireTime }: ApplePayOrder,
  walletAddress: string,
  amount: string,
  payment: ApplePayPayment
): Promise<OrderStatus | 'declined' | 'amount' | 'conflict' | 'internal' | 'unknown'> {
  try {
    const client = getCashPlatformClient();
    const { paymentData, paymentMethod, transactionIdentifier, billingContact, shippingContact } = payment;
    const fields = JSON.stringify({
      id,
      expireTime,
      walletAddress,
      cryptoAsset: 'CRYPTO_ASSET_USDC',
      network: 'NETWORK_BASE',
      depositAmount: { amount, currency: 'USD' },
      applePay: { billingContact, shippingContact, token: { transactionIdentifier, paymentMethod, paymentData: null } },
    });
    // The proto expects an object. Insert PassKit's signed JSON verbatim inside token.
    const body = fields.replace('"paymentData":null', () => '"paymentData":' + Buffer.from(paymentData, 'base64').toString('utf8'));
    const { data } = await readingServerTime(
      client.post<unknown>('/ramp/orders/buy', body, {
        headers: { ...client.opts.headers, 'x-device-id': await DeviceInfo.getUniqueId() },
        timeout: 18000,
      })
    );
    return order.parse(data).status;
  } catch (error) {
    // Never propagate or log raw errors from this endpoint.
    if (!(error instanceof RainbowFetchError)) return 'unknown';
    const parsed = gatewayError.safeParse(error.responseBody);
    if (!parsed.success) return 'unknown';
    const { code, message } = parsed.data;
    const status = error.response?.status;
    // The gateway maps both FailedPrecondition and InvalidArgument to public code 400.
    if (status === 400) {
      if (code === 9 || (code === 400 && message === "apple pay couldn't complete this purchase")) return 'declined';
      if (code === 400 && message === 'order request expired') return 'unknown';
      if (code === 3 || code === 400) return 'amount';
    }
    if (status === 409 && (code === 6 || code === 400)) return 'conflict';
    if (status === 500 && (code === 13 || code === 500)) return 'internal';
    return 'unknown';
  }
}

export async function getOrder(id: string, closedAt?: number): Promise<OrderStatus | 'notFound' | 'unknown'> {
  try {
    const client = getCashPlatformClient();
    const { data } = await readingServerTime(
      client.get<unknown>(`/ramp/orders/${id}`, {
        headers: { ...client.opts.headers, 'x-device-id': await DeviceInfo.getUniqueId() },
      })
    );
    return getOrderResponse.parse(data).order.status;
  } catch (error) {
    if (error instanceof RainbowFetchError && error.response?.status === 404) {
      const parsed = gatewayError.safeParse(error.responseBody);
      // Only ramp-service's explicit order-not-found proves the order doesn't exist; routing 404s return gRPC code 5.
      if (parsed.success && parsed.data.code === 404 && parsed.data.message === 'order not found') {
        if (closedAt === undefined) return 'notFound';
        const answeredAt = getErrorServerTime(error);
        // The lookup itself may have preceded expiry. Confirm with a fresh read once creation is closed.
        if (answeredAt !== undefined && answeredAt >= closedAt) return getOrder(id);
      }
    }
    return 'unknown';
  }
}
