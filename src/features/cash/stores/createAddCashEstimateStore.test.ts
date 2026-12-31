import { createBaseStore, destroyStore } from '@storesjs/stores';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createAddCashEstimateStore, getAddCashQuoteState } from './createAddCashEstimateStore';

vi.mock('react-native-dotenv', () => ({
  CASH_PLATFORM_API_KEY: 'cash-platform-key',
  CASH_PLATFORM_BASE_URL: 'https://cash-platform.test',
  LOG_DEBUG: undefined,
  LOG_LEVEL: undefined,
  PLATFORM_API_KEY: 'platform-key',
  PLATFORM_BASE_URL: 'https://platform.test',
}));

vi.mock('react-native-device-info', () => ({ default: { getUniqueId: async () => 'device-id' } }));

const WALLET = '0x1111111111111111111111111111111111111111';
const STALE_MS = 30_000;

type PendingRequest = { amount: string; resolve: (response: Response) => void };

const pendingRequests: PendingRequest[] = [];
const fetchMock = vi.fn((_url: string, init: RequestInit) => {
  const { amount } = JSON.parse(String(init.body)).buy.from;
  return new Promise<Response>(resolve => {
    pendingRequests.push({ amount, resolve });
  });
});
const cleanups: (() => void)[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  pendingRequests.length = 0;
  fetchMock.mockClear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status });
}

function estimate(paymentMethod: string, receive: string) {
  return { paymentMethod, cryptoAmount: { amount: receive, asset: 'CRYPTO_ASSET_USDC' } };
}

function receiving(receive: string) {
  return jsonResponse({ buy: { estimates: [estimate('PAYMENT_METHOD_APPLE_PAY', receive)] } });
}

function serverError() {
  return jsonResponse({ code: 13, message: 'internal error', details: [] }, 500);
}

async function respond(amount: string, response: Response) {
  const index = pendingRequests.findIndex(request => request.amount === amount);
  if (index === -1) throw new Error(`No pending request for ${amount}`);
  pendingRequests.splice(index, 1)[0].resolve(response);
  await vi.advanceTimersByTimeAsync(0);
}

function renderSheet() {
  const amountStore = createBaseStore(() => ({ amount: '0' }));
  const estimateStore = createAddCashEstimateStore(amountStore, WALLET);
  const unsubscribe = estimateStore.subscribe(() => undefined);
  cleanups.push(() => {
    unsubscribe();
    destroyStore(estimateStore, { clearQueryCache: true });
  });

  // @storesjs/stores turns `paramChangeThrottle` off when NODE_ENV is 'test': the store adopts a new amount
  // on the next microtask instead of after 300 ms, so `setAmount` leaves the store on the previous amount.
  const setAmount = (amount: string) => amountStore.setState({ amount });

  return {
    quote: () => getAddCashQuoteState(amountStore.getState().amount, estimateStore.getState()),
    retry: async () => {
      void estimateStore.getState().fetch(undefined, { force: true });
      await vi.advanceTimersByTimeAsync(0);
    },
    setAmount,
    type: async (amount: string) => {
      setAmount(amount);
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

it('shows a receive amount only for the amount it was estimated for', async () => {
  const sheet = renderSheet();

  await sheet.type('50');
  expect(sheet.quote()).toEqual({ reason: 'loading', previousReceive: null });
  await respond('50.00', receiving('44.86'));
  expect(sheet.quote()).toEqual({ reason: 'ready', receive: '44.86' });

  sheet.setAmount('1000');
  expect(sheet.quote()).toEqual({ reason: 'loading', previousReceive: '44.86' });
  await vi.advanceTimersByTimeAsync(0);
  await respond('1000.00', receiving('904.61'));
  expect(sheet.quote()).toEqual({ reason: 'ready', receive: '904.61' });

  await sheet.type('50');
  expect(sheet.quote()).toEqual({ reason: 'ready', receive: '44.86' });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('shows an error instead of a receive amount when the request fails, and recovers on retry', async () => {
  const sheet = renderSheet();
  await sheet.type('50');
  await respond('50.00', receiving('44.86'));

  await sheet.type('1000');
  await respond('1000.00', serverError());
  expect(sheet.quote()).toEqual({ reason: 'error' });

  await sheet.retry();
  expect(sheet.quote()).toEqual({ reason: 'loading', previousReceive: null });
  await respond('1000.00', receiving('904.61'));
  expect(sheet.quote()).toEqual({ reason: 'ready', receive: '904.61' });
});

it('replaces an error with loading as soon as the amount changes, before requesting the new amount', async () => {
  const sheet = renderSheet();
  await sheet.type('50');
  await respond('50.00', serverError());
  await sheet.type('500');
  await respond('500.00', serverError());

  sheet.setAmount('50');
  expect(sheet.quote()).toEqual({ reason: 'loading', previousReceive: null });
  expect(fetchMock).toHaveBeenCalledTimes(2);

  await vi.advanceTimersByTimeAsync(0);
  await respond('50.00', receiving('44.86'));
  expect(sheet.quote()).toEqual({ reason: 'ready', receive: '44.86' });
});

it('shows an error instead of the shown receive amount when refreshing it fails, and recovers on retry', async () => {
  const sheet = renderSheet();
  await sheet.type('50');
  await respond('50.00', receiving('44.86'));

  await vi.advanceTimersByTimeAsync(STALE_MS);
  await respond('50.00', serverError());
  expect(sheet.quote()).toEqual({ reason: 'error' });

  await sheet.retry();
  expect(sheet.quote()).toEqual({ reason: 'loading', previousReceive: '44.86' });
  await respond('50.00', receiving('44.90'));
  expect(sheet.quote()).toEqual({ reason: 'ready', receive: '44.90' });
});

it('reads the Apple Pay estimate when the response also lists the planned card estimate first', async () => {
  const sheet = renderSheet();
  await sheet.type('50');
  await respond(
    '50.00',
    jsonResponse({ buy: { estimates: [estimate('PAYMENT_METHOD_CARD', '45.50'), estimate('PAYMENT_METHOD_APPLE_PAY', '44.86')] } })
  );

  expect(sheet.quote()).toEqual({ reason: 'ready', receive: '44.86' });
});

it.each([
  ['50.', '50.00'],
  ['5.5', '5.50'],
  ['9999.99', '9999.99'],
])('requests the estimate for %s as %s USD with the device id and the platform API key', async (input, amount) => {
  const sheet = renderSheet();
  await sheet.type(input);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('https://platform.test/v1/ramp/orders/estimate-fees');
  expect(init.headers).toMatchObject({ 'Authorization': 'Bearer platform-key', 'x-device-id': 'device-id' });
  expect(JSON.parse(String(init.body))).toEqual({
    walletAddress: WALLET,
    buy: { from: { amount, currency: 'USD' }, to: 'CRYPTO_ASSET_USDC', network: 'NETWORK_BASE' },
  });
});

it.each([
  ['0', 'empty'],
  ['0.', 'empty'],
  ['4.99', 'belowMin'],
])('sends no request for %s and shows %s', async (input, reason) => {
  const sheet = renderSheet();
  await sheet.type(input);

  expect(sheet.quote()).toEqual({ reason });
  expect(fetchMock).not.toHaveBeenCalled();
});
