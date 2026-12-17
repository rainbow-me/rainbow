import { createBaseStore } from '@storesjs/stores';
import { createMMKV } from 'react-native-mmkv';
import { v4 as uuid } from 'uuid';

import { requireAddress } from '@/features/address/core/requireAddress';
import { logger, RainbowError } from '@/logger';
import { pendingTransactionsActions } from '@/state/pendingTransactions';

import { APPLE_PAY_COUNTRY_CODE, APPLE_PAY_CURRENCY_CODE, APPLE_PAY_MERCHANT_ID, applePay } from '../services/applePay';
import { USES_STAGING_PLATFORM } from '../services/cashPlatformClient';
import { getCreationClosedAt, getServerNow, ORDER_REQUEST_TTL_MS } from '../services/rampClock';
import { createBuyOrder, getOrder, type ApplePayOrder, type ApplePayPayment } from '../services/rampDeviceClient';
import { OrderFailureReason, OrderStatus, type BuyOrder } from '../services/rampOrder';
import { buildCashPurchaseTransaction } from '../utils/buildCashPurchaseTransaction';

export type PaymentState =
  | { status: 'idle' }
  | { status: 'authorizing' }
  | { status: 'charging' }
  /** The Apple Pay sheet has closed and the order has no final status yet. */
  | {
      status: 'pending';
      /** Epoch ms the Apple Pay sheet closed; 0 for an order recovered after a restart. */
      placedAt: number;
    }
  | { status: 'completed' }
  | { status: 'failed'; reason: 'declined' | 'generic' };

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

  function recordPurchase(order: Extract<BuyOrder, { status: OrderStatus.Completed }>) {
    try {
      const walletAddress = requireAddress(order.walletAddress, '[applePayStore] ramp returned an invalid wallet address');
      pendingTransactionsActions.addPendingTransaction({
        address: walletAddress,
        pendingTransaction: buildCashPurchaseTransaction({ order, walletAddress }),
      });
    } catch (error) {
      logger.error(new RainbowError('[applePayStore] failed to enqueue purchase transaction', error), { orderId: order.id });
    }
  }

  function finish(payment: Extract<PaymentState, { status: 'completed' | 'failed' }>) {
    storage.remove(key);
    setPayment(payment);
  }

  /** Applies a final result and returns true, or returns false while the order is still in flight. */
  function settle(result: BuyOrder | 'notFound' | 'declined' | 'amount'): boolean {
    if (typeof result === 'object') {
      if (result.status === OrderStatus.Completed) {
        // Recorded before the saved order is cleared: a kill in between records again on resume,
        // and the pending transaction store replaces an entry with the same hash.
        recordPurchase(result);
        finish({ status: 'completed' });
        return true;
      }
      if (result.status !== OrderStatus.Failed) return false;
    }
    const declined = result === 'declined' || (typeof result === 'object' && result.failureReason === OrderFailureReason.PaymentRejected);
    finish({ status: 'failed', reason: declined ? 'declined' : 'generic' });
    return true;
  }

  // A timeout, even after days, isn't proof that the charge failed.
  async function poll(order: ApplePayOrder, delay = 2000): Promise<void> {
    const result = await getOrder(order.id, getCreationClosedAt(order.expireTime));
    if (result === 'unknown' || !settle(result)) setTimeout(() => void poll(order, Math.min(delay * 2, 60000)), delay);
  }

  function resume() {
    if (get().payment.status !== 'idle') return;
    const saved = storage.getString(key);
    if (!saved) return;
    setPayment({ status: 'pending', placedAt: 0 });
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
    async function submit(): Promise<BuyOrder | 'declined' | 'amount' | 'notFound' | 'unknown'> {
      const first = await createBuyOrder(order, walletAddress, amount, authorized);
      if (first === 'conflict') return getOrder(order.id);
      if (first !== 'internal') return first;
      const existing = await getOrder(order.id);
      if (existing !== 'notFound') return existing;
      const retry = await createBuyOrder(order, walletAddress, amount, authorized);
      return retry === 'internal' || retry === 'conflict' ? getOrder(order.id) : retry;
    }
    const result = await submit();
    // The purchase is recorded from GetOrder, so even a completed create response is followed by a lookup.
    if (result === 'unknown' || (typeof result === 'object' && result.status !== OrderStatus.Failed)) {
      applePay.completeAuthorization(true);
      setPayment({ status: 'pending', placedAt: Date.now() });
      void poll(order);
      return;
    }
    applePay.completeAuthorization(false);
    settle(result);
  }

  return {
    payment: { status: 'idle' },
    walletAddress: null,
    pay,
    resume,
    reset: () => {
      const { status } = get().payment;
      if (status === 'failed' || status === 'completed') set({ payment: { status: 'idle' }, walletAddress: null });
      else if (status !== 'idle') set({ walletAddress: null });
    },
  };
});

export function hasPendingApplePayOrder(): boolean {
  return useApplePayStore.getState().payment.status !== 'idle' || Boolean(storage.getString(key));
}
