import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { pendingTransactionsActions } from '@/state/pendingTransactions';

import { applePay } from '../services/applePay';
import { buildCashPurchaseTransaction } from '../utils/buildCashPurchaseTransaction';

vi.mock('../services/applePay', () => ({
  APPLE_PAY_MERCHANT_ID: 'merchant.test',
  APPLE_PAY_COUNTRY_CODE: 'US',
  APPLE_PAY_CURRENCY_CODE: 'USD',
  applePay: { presentPayment: vi.fn(), completeAuthorization: vi.fn() },
}));
vi.mock('react-native-device-info', () => ({ default: { getUniqueId: async () => 'test-device-12345' } }));
vi.mock('react-native-dotenv', () => ({
  PLATFORM_API_KEY: 'fixture',
  PLATFORM_BASE_URL: 'https://platform.test',
  CASH_PLATFORM_API_KEY: 'fixture',
  CASH_PLATFORM_BASE_URL: 'https://staging.test',
}));
vi.mock('@/env', () => ({ IS_STORE_INSTALL: true }));
vi.mock('@/logger', () => ({
  logger: { debug: vi.fn(), error: vi.fn(), warn: vi.fn() },
  RainbowError: class RainbowError extends Error {},
}));
vi.mock('@/state/pendingTransactions', () => ({ pendingTransactionsActions: { addPendingTransaction: vi.fn() } }));
vi.mock('../utils/buildCashPurchaseTransaction', () => ({ buildCashPurchaseTransaction: vi.fn() }));
vi.mock('./cashPlatformSettingStore', () => ({ useCashPlatformSettingStore: { getState: () => ({ useStagingPlatform: false }) } }));
const saved = vi.hoisted(() => new Map<string, string>());
vi.mock('react-native-mmkv', () => ({
  createMMKV: () => ({ set: saved.set.bind(saved), getString: (key: string) => saved.get(key), remove: saved.delete.bind(saved) }),
}));

const raw = String.raw`{ "version":"EC_v1", "data":"a\/b", "header":{}, "signature":"test" }`;
const billingContact = {
  givenName: 'Test',
  familyName: 'User',
  addressLines: ['Street'],
  country: 'US',
  countryCode: 'US',
  postalCode: '10001',
  locality: 'City',
  administrativeArea: 'NY',
  subAdministrativeArea: '',
  subLocality: '',
};
const wallet = '0x1111111111111111111111111111111111111111';
const fiat = { amount: '10.00', currency: 'USD' };
const request = vi.fn<typeof fetch>();
const unavailable = () => json({ code: 14, message: 'unavailable' }, 503);

function savedOrder(): { id: string; expireTime: string } {
  return JSON.parse(String(saved.get('production')));
}

function missing(date?: number, code = 404, message = 'order not found') {
  const response = json({ code, message }, 404);
  if (date) response.headers.set('Date', new Date(date).toUTCString());
  return response;
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

function lookup(id: string, status: string) {
  return json({ order: { id, status } });
}

const txHash = '0xABCDEF0000000000000000000000000000000000000000000000000000000001';

function completed(id: string) {
  return json({
    order: {
      id,
      status: 'ORDER_STATUS_COMPLETED',
      walletAddress: wallet.toLowerCase(),
      transactionHash: txHash,
      cryptoAmount: { amount: '9.5', asset: 'CRYPTO_ASSET_USDC' },
      network: 'NETWORK_BASE',
      fiatAmount: fiat,
    },
  });
}

function failed(id: string, failureReason: string) {
  return json({ order: { id, status: 'ORDER_STATUS_FAILED', failureReason } });
}

async function loadStore() {
  vi.resetModules();
  return (await import('./applePayStore')).useApplePayStore.getState;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', request);
  vi.mocked(applePay.presentPayment).mockResolvedValue({
    paymentData: btoa(raw),
    transactionIdentifier: 'transaction',
    paymentMethod: { network: 'Visa', displayName: 'Test' },
    billingContact,
    shippingContact: { emailAddress: 'test@example.com' },
  });
});

afterEach(() => {
  saved.clear();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('persists only the ID and server-anchored expiry before charging, preserves signed JSON, and suppresses concurrent payments', async () => {
  const state = await loadStore();
  const { estimateApplePayBuy } = await import('../services/rampDeviceClient');
  const skewedServerNow = Math.floor(Date.now() / 1000) * 1000 + 3600_000;
  const estimateResponse = json({
    buy: {
      estimates: [{ paymentMethod: 'PAYMENT_METHOD_APPLE_PAY', cryptoAmount: { amount: '8.66', asset: 'CRYPTO_ASSET_USDC' } }],
    },
  });
  estimateResponse.headers.set('Date', new Date(skewedServerNow).toUTCString());
  request.mockResolvedValueOnce(estimateResponse);
  await estimateApplePayBuy({ amount: fiat.amount, walletAddress: wallet }, null);

  let snapshot;
  request.mockImplementationOnce(async () => {
    snapshot = [...saved.values()];
    return json({ id: savedOrder().id, status: 'ORDER_STATUS_PROCESSING' });
  });
  const first = state().pay(wallet, fiat.amount);
  await state().pay(wallet, fiat.amount);
  await first;
  expect(request.mock.calls.map(([, opts]) => opts?.method)).toEqual(['post', 'post', 'get']);
  expect(applePay.presentPayment).toHaveBeenCalledExactlyOnceWith('merchant.test', fiat.amount, 'US', 'USD');
  const [url, options] = request.mock.calls[1];
  expect(url).toBe('https://platform.test/v1/ramp/orders/buy');
  expect(options?.headers).toMatchObject({ 'x-device-id': 'test-device-12345', 'Authorization': 'Bearer fixture' });
  const body = String(options?.body);
  expect(body).toContain(raw);
  const order = JSON.parse(body);
  expect(order.expireTime).toBe(new Date(skewedServerNow + 60000).toISOString());
  expect(snapshot).toEqual([JSON.stringify({ id: order.id, expireTime: order.expireTime })]);
  expect(order).toMatchObject({
    walletAddress: wallet,
    depositAmount: fiat,
    applePay: {
      billingContact,
      shippingContact: { emailAddress: 'test@example.com' },
      token: {
        paymentData: JSON.parse(raw),
        transactionIdentifier: 'transaction',
        paymentMethod: { network: 'Visa', displayName: 'Test' },
      },
    },
  });
  expect(state().payment).toEqual({ status: 'pending', placedAt: Date.now() });
  expect(saved.size).toBe(1);
  expect(applePay.completeAuthorization).toHaveBeenCalledWith(true);
});

it('resumes after restart, ignores routing 404s and pre-expiry absence, and unlocks only after post-expiry order not found', async () => {
  const original = await loadStore();
  request.mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(unavailable());
  await original().pay(wallet, fiat.amount);
  await vi.advanceTimersByTimeAsync(0);
  expect(applePay.completeAuthorization).toHaveBeenCalledWith(true);
  const { expireTime } = savedOrder();
  const afterExpiry = Date.parse(expireTime) + 3000;

  vi.clearAllTimers();
  vi.resetModules();
  const restarted = await import('./applePayStore');
  const state = restarted.useApplePayStore.getState;
  expect(restarted.hasPendingApplePayOrder()).toBe(true);

  request
    .mockResolvedValueOnce(missing(afterExpiry, 5, 'Not Found'))
    .mockResolvedValueOnce(missing(afterExpiry, 404, 'route not found'))
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(missing(Date.parse(expireTime) - 1000))
    .mockResolvedValueOnce(missing(afterExpiry))
    .mockResolvedValueOnce(missing());

  state().resume();
  await vi.advanceTimersByTimeAsync(0);
  state().reset();
  await state().pay(wallet, fiat.amount);
  expect(state().payment).toEqual({ status: 'pending', placedAt: 0 });
  expect(applePay.presentPayment).toHaveBeenCalledTimes(1);

  await vi.advanceTimersByTimeAsync(2000);
  expect(state().payment.status).toBe('pending');
  await vi.advanceTimersByTimeAsync(4000);
  expect(state().payment.status).toBe('pending');
  await vi.advanceTimersByTimeAsync(8000);
  expect(state().payment.status).toBe('pending');
  await vi.advanceTimersByTimeAsync(16000);

  expect(state().payment).toEqual({ status: 'failed', reason: 'generic' });
  expect(saved.size).toBe(0);
  expect(restarted.hasPendingApplePayOrder()).toBe(true);
  state().reset();
  expect(restarted.hasPendingApplePayOrder()).toBe(false);
});

it('recovers a late order when the post-expiry confirmation lookup succeeds', async () => {
  const state = await loadStore();
  const id = '00000000-0000-4000-8000-000000000004';
  saved.set('production', JSON.stringify({ id, expireTime: new Date(Date.now() - 10_000).toISOString() }));
  request
    .mockResolvedValueOnce(missing(Date.now() + 5_000))
    .mockResolvedValueOnce(lookup(id, 'ORDER_STATUS_PROCESSING'))
    .mockResolvedValueOnce(completed(id));

  state().resume();
  await vi.advanceTimersByTimeAsync(0);
  expect(state().payment).toEqual({ status: 'pending', placedAt: 0 });
  expect(saved.size).toBe(1);

  await vi.advanceTimersByTimeAsync(2000);
  expect(state().payment).toEqual({ status: 'completed' });
  expect(saved.size).toBe(0);
});

it('retries INTERNAL once with the identical body after not found, and stops if INTERNAL repeats', async () => {
  const state = await loadStore();
  request
    .mockResolvedValueOnce(json({ code: 500, message: 'internal server error' }, 500))
    .mockResolvedValueOnce(missing())
    .mockImplementationOnce(async () => json({ id: savedOrder().id, status: 'ORDER_STATUS_PENDING' }));
  await state().pay(wallet, fiat.amount);
  expect(request.mock.calls.map(([, opts]) => opts?.method).slice(0, 3)).toEqual(['post', 'get', 'post']);
  expect(request.mock.calls[2][1]?.body).toBe(request.mock.calls[0][1]?.body);
  expect(state().payment.status).toBe('pending');

  vi.clearAllTimers();
  saved.clear();
  const fresh = await loadStore();
  request.mockReset();
  vi.mocked(applePay.completeAuthorization).mockReset();
  request
    .mockResolvedValueOnce(json({ code: 500, message: 'internal server error' }, 500))
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(json({ code: 500, message: 'internal server error' }, 500))
    .mockResolvedValueOnce(missing());
  await fresh().pay(wallet, fiat.amount);
  expect(request.mock.calls.map(([, opts]) => opts?.method)).toEqual(['post', 'get', 'post', 'get']);
  expect(applePay.completeAuthorization).toHaveBeenCalledExactlyOnceWith(false);
  expect(fresh().payment).toEqual({ status: 'failed', reason: 'generic' });
  expect(saved.size).toBe(0);
});

it.each([
  [9, 'decline', { status: 'failed', reason: 'declined' }, false, 0],
  [400, "apple pay couldn't complete this purchase", { status: 'failed', reason: 'declined' }, false, 0],
  [400, 'invalid deposit amount', { status: 'failed', reason: 'generic' }, false, 0],
  [400, 'order request expired', { status: 'pending', placedAt: expect.any(Number) }, true, 1],
] as const)('handles 400 (%s %s)', async (code, message, expectedPayment, authorized, expectedSaved) => {
  const state = await loadStore();
  request.mockResolvedValueOnce(json({ code, message }, 400)).mockResolvedValueOnce(unavailable());
  await state().pay(wallet, fiat.amount);
  await vi.advanceTimersByTimeAsync(0);
  expect(state().payment).toEqual(expectedPayment);
  expect(saved.size).toBe(expectedSaved);
  expect(applePay.completeAuthorization).toHaveBeenCalledExactlyOnceWith(authorized);
});

it('resolves 409 ALREADY_EXISTS via GetOrder for both existing and unowned orders', async () => {
  const state = await loadStore();
  request
    .mockResolvedValueOnce(json({ code: 400, message: 'order already exists with different fields' }, 409))
    .mockImplementationOnce(async () => lookup(String(savedOrder().id), 'ORDER_STATUS_PROCESSING'));
  await state().pay(wallet, fiat.amount);
  expect(request.mock.calls.map(([, opts]) => opts?.method).slice(0, 2)).toEqual(['post', 'get']);
  expect(applePay.completeAuthorization).toHaveBeenCalledExactlyOnceWith(true);
  expect(state().payment.status).toBe('pending');
  expect(saved.size).toBe(1);

  vi.clearAllTimers();
  saved.clear();
  const fresh = await loadStore();
  request.mockReset();
  vi.mocked(applePay.completeAuthorization).mockReset();
  request.mockResolvedValueOnce(json({ code: 6, message: 'already exists' }, 409)).mockResolvedValueOnce(missing());
  await fresh().pay(wallet, fiat.amount);
  expect(request.mock.calls.map(([, opts]) => opts?.method)).toEqual(['post', 'get']);
  expect(applePay.completeAuthorization).toHaveBeenCalledExactlyOnceWith(false);
  expect(fresh().payment).toEqual({ status: 'failed', reason: 'generic' });
  expect(saved.size).toBe(0);
});

it('returns silently to the keypad on cancellation', async () => {
  const state = await loadStore();
  vi.mocked(applePay.presentPayment).mockResolvedValueOnce(null);
  await state().pay(wallet, fiat.amount);
  expect(state().payment.status).toBe('idle');
  expect(request).not.toHaveBeenCalled();
  expect(saved.size).toBe(0);
  expect(applePay.completeAuthorization).not.toHaveBeenCalled();
});

it('waits for POST timeout and completes authorization exactly once even if polling later fails', async () => {
  const state = await loadStore();
  request
    .mockImplementationOnce(
      (_, options) =>
        new Promise((_, reject) => {
          options?.signal?.addEventListener('abort', () => reject(new DOMException('timeout', 'AbortError')));
        })
    )
    .mockResolvedValueOnce(unavailable());

  const pending = state().pay(wallet, fiat.amount);
  await vi.advanceTimersByTimeAsync(17_000);
  expect(state().payment.status).toBe('charging');
  expect(applePay.completeAuthorization).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1_000);
  await pending;

  expect(applePay.completeAuthorization).toHaveBeenCalledExactlyOnceWith(true);
  expect(state().payment.status).toBe('pending');

  request.mockImplementationOnce(async () => lookup(savedOrder().id, 'ORDER_STATUS_FAILED'));
  await vi.advanceTimersByTimeAsync(2_000);
  expect(state().payment).toEqual({ status: 'failed', reason: 'generic' });
  expect(saved.size).toBe(0);
  expect(applePay.completeAuthorization).toHaveBeenCalledExactlyOnceWith(true);
});

it('keeps polling when INTERNAL lookup is 503 or POST returns a malformed 2xx', async () => {
  const state = await loadStore();
  request
    .mockResolvedValueOnce(json({ code: 500, message: 'internal server error' }, 500))
    .mockResolvedValueOnce(unavailable())
    .mockResolvedValueOnce(unavailable());
  await state().pay(wallet, fiat.amount);
  await vi.advanceTimersByTimeAsync(0);
  expect(state().payment.status).toBe('pending');
  expect(saved.size).toBe(1);
  expect(applePay.completeAuthorization).toHaveBeenCalledExactlyOnceWith(true);

  vi.clearAllTimers();
  const fresh = await loadStore();
  saved.clear();
  request.mockReset();
  vi.mocked(applePay.completeAuthorization).mockReset();
  request
    .mockResolvedValueOnce(json({ id: '00000000-0000-4000-8000-000000000005', status: 'ORDER_STATUS_UNSPECIFIED' }))
    .mockResolvedValueOnce(unavailable());
  await fresh().pay(wallet, fiat.amount);
  await vi.advanceTimersByTimeAsync(0);
  expect(fresh().payment.status).toBe('pending');
  expect(saved.size).toBe(1);
  expect(applePay.completeAuthorization).toHaveBeenCalledExactlyOnceWith(true);
});

it.each([
  ['completed', completed, { status: 'completed' }, 1],
  ['declined', (id: string) => failed(id, 'ORDER_FAILURE_REASON_PAYMENT_REJECTED'), { status: 'failed', reason: 'declined' }, 0],
  ['failed', (id: string) => failed(id, 'ORDER_FAILURE_REASON_UNSPECIFIED'), { status: 'failed', reason: 'generic' }, 0],
] as const)('polls through PENDING and PROCESSING until the order is %s, then stops', async (_, terminal, expected, recorded) => {
  vi.resetModules();
  const restarted = await import('./applePayStore');
  const state = restarted.useApplePayStore.getState;
  const id = '00000000-0000-4000-8000-000000000006';
  saved.set('production', JSON.stringify({ id, expireTime: new Date(Date.now() + 60_000).toISOString() }));
  request
    .mockResolvedValueOnce(lookup(id, 'ORDER_STATUS_PENDING'))
    .mockResolvedValueOnce(lookup(id, 'ORDER_STATUS_PROCESSING'))
    .mockResolvedValueOnce(terminal(id));

  state().resume();
  await vi.advanceTimersByTimeAsync(2000);
  expect(state().payment).toEqual({ status: 'pending', placedAt: 0 });
  expect(restarted.hasPendingApplePayOrder()).toBe(true);
  await state().pay(wallet, fiat.amount);
  expect(applePay.presentPayment).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(4000);
  expect(state().payment).toEqual(expected);
  expect(saved.size).toBe(0);
  await vi.advanceTimersByTimeAsync(600_000);
  expect(request).toHaveBeenCalledTimes(3);
  expect(pendingTransactionsActions.addPendingTransaction).toHaveBeenCalledTimes(recorded);
});

it('records a completed purchase for the order wallet, even after the sheet reset it', async () => {
  const state = await loadStore();
  request
    .mockImplementationOnce(async () => json({ id: savedOrder().id, status: 'ORDER_STATUS_PROCESSING' }))
    .mockImplementationOnce(async () => lookup(savedOrder().id, 'ORDER_STATUS_PROCESSING'))
    .mockImplementationOnce(async () => completed(savedOrder().id));
  const transaction = { hash: txHash };
  vi.mocked(buildCashPurchaseTransaction).mockReturnValueOnce(transaction as never);
  await state().pay(wallet, fiat.amount);
  const { id } = savedOrder();
  state().reset();
  await vi.advanceTimersByTimeAsync(2000);

  expect(state().payment).toEqual({ status: 'completed' });
  expect((await import('./applePayStore')).hasPendingApplePayOrder()).toBe(false);
  expect(buildCashPurchaseTransaction).toHaveBeenCalledExactlyOnceWith({
    order: expect.objectContaining({
      id,
      status: 'ORDER_STATUS_COMPLETED',
      transactionHash: txHash,
      cryptoAmount: { amount: '9.5', asset: 'CRYPTO_ASSET_USDC' },
      network: 'NETWORK_BASE',
      fiatAmount: fiat,
    }),
    walletAddress: wallet,
  });
  expect(pendingTransactionsActions.addPendingTransaction).toHaveBeenCalledExactlyOnceWith({
    address: wallet,
    pendingTransaction: transaction,
  });
  state().reset();
  expect(state().payment).toEqual({ status: 'idle' });
});
