import { createBaseStore } from '@storesjs/stores';
import { createMMKV } from 'react-native-mmkv';
import { v4 as uuid } from 'uuid';

import { APPLE_PAY_COUNTRY_CODE, APPLE_PAY_CURRENCY_CODE, APPLE_PAY_MERCHANT_ID, applePay } from '../services/applePay';
import { USES_STAGING_PLATFORM } from '../services/cashPlatformClient';
import { getCreationClosedAt, getServerNow, ORDER_REQUEST_TTL_MS } from '../services/rampClock';
import { createBuyOrder, getOrder, type ApplePayOrder, type ApplePayPayment } from '../services/rampDeviceClient';

type PaymentState =
  | { status: 'idle' }
  | { status: 'authorizing' }
  | { status: 'charging' }
  | { status: 'unknown' }
  | { status: 'processing' }
  | { status: 'failed'; reason: 'declined' | 'amount' | 'generic' };

type PaymentStore = {
  payment: PaymentState;
  walletAddress: string | null;
  resume: () => void;
  pay: (walletAddress: string, amount: string) => Promise<void>;
  reset: () => void;
};

const key = USES_STAGING_PLATFORM ? 'staging' : 'production';
const storage = createMMKV({ id: 'cash-apple-pay' });

export const useApplePayStore = createBaseStore<PaymentStore>((set, get) => {
  function setPayment(payment: PaymentState) {
    set({ payment });
  }

  function finish(result: Exclude<Awaited<ReturnType<typeof getOrder>>, 'unknown'> | 'amount' | 'declined') {
    storage.remove(key);
    if (result === 'amount' || result === 'declined') setPayment({ status: 'failed', reason: result });
    else if (result === 'ORDER_STATUS_FAILED' || result === 'notFound') setPayment({ status: 'failed', reason: 'generic' });
    else setPayment({ status: 'processing' });
  }

  // A timeout, even after days, isn't proof that the charge failed.
  async function poll(order: ApplePayOrder, delay = 2000): Promise<void> {
    const result = await getOrder(order.id, getCreationClosedAt(order.expireTime));
    if (result === 'unknown') {
      setTimeout(() => void poll(order, Math.min(delay * 2, 60000)), delay);
    } else finish(result);
  }

  function resume() {
    if (get().payment.status !== 'idle') return;
    const saved = storage.getString(key);
    if (!saved) return;
    setPayment({ status: 'unknown' });
    void poll(JSON.parse(saved));
  }

  async function pay(walletAddress: string, amount: string) {
    resume();
    if (get().payment.status !== 'idle') return;
    set({ payment: { status: 'authorizing' }, walletAddress });
    let order: ApplePayOrder;
    let payment: ApplePayPayment | null = null;
    try {
      payment = await applePay.presentPayment(APPLE_PAY_MERCHANT_ID, amount, APPLE_PAY_COUNTRY_CODE, APPLE_PAY_CURRENCY_CODE);
      if (!payment) {
        setPayment({ status: 'idle' });
        return;
      }
      order = { id: uuid(), expireTime: new Date(getServerNow() + ORDER_REQUEST_TTL_MS).toISOString() };
      storage.set(key, JSON.stringify(order));
    } catch {
      if (payment) applePay.completeAuthorization(false);
      setPayment({ status: 'failed', reason: 'generic' });
      return;
    }

    const authorized = payment;
    setPayment({ status: 'charging' });
    async function submit(): Promise<Exclude<Awaited<ReturnType<typeof createBuyOrder>>, 'conflict' | 'internal'> | 'notFound'> {
      const first = await createBuyOrder(order, walletAddress, amount, authorized);
      if (first === 'conflict') return getOrder(order.id);
      if (first !== 'internal') return first;
      const existing = await getOrder(order.id);
      if (existing !== 'notFound') return existing;
      const retry = await createBuyOrder(order, walletAddress, amount, authorized);
      return retry === 'internal' || retry === 'conflict' ? getOrder(order.id) : retry;
    }
    const result = await submit();
    if (result === 'unknown') {
      applePay.completeAuthorization(true);
      setPayment({ status: 'unknown' });
      void poll(order);
      return;
    }
    applePay.completeAuthorization(
      result !== 'declined' && result !== 'amount' && result !== 'ORDER_STATUS_FAILED' && result !== 'notFound'
    );
    finish(result);
  }

  return {
    payment: { status: 'idle' },
    walletAddress: null,
    pay,
    resume,
    reset: () => {
      const { status } = get().payment;
      if (status === 'failed' || status === 'processing') set({ payment: { status: 'idle' }, walletAddress: null });
      else if (status !== 'idle') set({ walletAddress: null });
    },
  };
});

export function hasPendingApplePayOrder(): boolean {
  return useApplePayStore.getState().payment.status !== 'idle' || Boolean(storage.getString(key));
}
