import { time } from '@/framework/core/utils/time';
import { RainbowFetchError } from '@/framework/data/http/rainbowFetch';

/** How long a submission may be replayed before the backend refuses to create its order. */
export const ORDER_REQUEST_TTL_MS = time.minutes(1);
/** Allowance for drift between the gateway stamping the `Date` header and the service enforcing the expiry. */
export const ORDER_SERVER_CLOCK_MARGIN_MS = time.seconds(2);

// ---- Server clock ------------------------------------------------------------
// The backend enforces order expiry on its own clock. A response's `Date` header is the only reading of it, so the
// latest one anchors a monotonic estimate that a wrong or adjusted device clock cannot skew.

let serverClock: { serverTime: number; readAt: number } | null = null;

function parseServerTime(headers: Headers): number | undefined {
  const date = headers.get('date');
  const serverTime = date ? Date.parse(date) : NaN;
  return Number.isFinite(serverTime) ? serverTime : undefined;
}

// Every reading trails the backend by its transit, so a reading behind the current estimate is staler and is skipped.
function recordServerTime(headers: Headers): void {
  const serverTime = parseServerTime(headers);
  if (serverTime === undefined || (serverClock && serverTime <= getServerNow())) return;
  serverClock = { serverTime, readAt: performance.now() };
}

export async function readingServerTime<T extends { headers: Headers }>(request: Promise<T>): Promise<T> {
  try {
    const response = await request;
    recordServerTime(response.headers);
    return response;
  } catch (error) {
    if (error instanceof RainbowFetchError && error.response) recordServerTime(error.response.headers);
    throw error;
  }
}

/**
 * Estimate of the backend's clock in epoch ms. It trails the backend by up to the header's 1s resolution plus the
 * response's transit; before any ramp response it falls back to the device clock.
 */
export function getServerNow(): number {
  return serverClock ? serverClock.serverTime + (performance.now() - serverClock.readAt) : Date.now();
}

/** The backend's clock when it produced a failed response. */
export function getErrorServerTime(error: unknown): number | undefined {
  return error instanceof RainbowFetchError && error.response ? parseServerTime(error.response.headers) : undefined;
}

/**
 * From this instant on the backend's clock it can no longer create the order, so its absence is final.
 * Rounded up to a whole second, the resolution of the `Date` header it is compared against.
 */
export function getCreationClosedAt(expireTime: string): number {
  return Math.ceil((Date.parse(expireTime) + ORDER_SERVER_CLOCK_MARGIN_MS) / 1000) * 1000;
}
