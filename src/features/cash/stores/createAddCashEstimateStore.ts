import { createQueryStore, getQueryKey, type QueryStoreState, type Store } from '@storesjs/stores';

import { time } from '@/framework/core/utils/time';

import { isSubmittableCashAmount } from '../screens/add-cash-sheet/addCashAmountModel';
import { estimateApplePayBuy } from '../services/rampDeviceClient';

type EstimateParams = { amount: string | null };
type EstimateStoreState = QueryStoreState<string | null, EstimateParams>;

export type AddCashQuoteState =
  | { reason: 'empty' }
  | { reason: 'belowMin' }
  | { reason: 'loading'; previousReceive: string | null }
  | { reason: 'ready'; receive: string }
  | { reason: 'error' };

/** The amount the estimate is requested for, or `null` when the input can't be submitted. */
function toEstimateAmount(amountInput: string): string | null {
  return isSubmittableCashAmount(amountInput) ? Number(amountInput).toFixed(2) : null;
}

/**
 * Estimates what `walletAddress` receives for the amount typed into an Add Cash sheet. Create one
 * per sheet and destroy it with the sheet.
 */
export function createAddCashEstimateStore(amountStore: Store<{ amount: string }>, walletAddress: string) {
  return createQueryStore<string | null, EstimateParams>({
    fetcher: ({ amount }, abortController) => (amount === null ? null : estimateApplePayBuy({ amount, walletAddress }, abortController)),
    params: {
      amount: $ => $(amountStore, s => toEstimateAmount(s.amount)),
    },
    keepPreviousData: true,
    paramChangeThrottle: 300,
    retry: false,
    staleTime: time.seconds(30),
  });
}

/**
 * What the sheet shows for `amountInput`. A receive amount is `ready` only when it was estimated
 * for exactly this input and the latest request for it didn't fail. An error shows only when the
 * store's current query is this input's: after an edit, the store keeps the previous query's status
 * until the throttled request starts.
 */
export function getAddCashQuoteState(amountInput: string, state: EstimateStoreState): AddCashQuoteState {
  if (Number(amountInput) === 0) return { reason: 'empty' };

  const amount = toEstimateAmount(amountInput);
  if (amount === null) return { reason: 'belowMin' };

  const queryKey = getQueryKey<EstimateParams>({ amount });
  if (state.status === 'error' && state.queryKey === queryKey) return { reason: 'error' };

  const entry = state.getCacheEntry(queryKey);
  if (entry?.data && !entry.errorInfo) return { reason: 'ready', receive: entry.data };
  return { reason: 'loading', previousReceive: state.getData() };
}
