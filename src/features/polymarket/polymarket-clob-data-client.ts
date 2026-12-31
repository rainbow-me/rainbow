import { Chain, ClobClient } from '@polymarket/clob-client-v2';

import { POLYMARKET_CLOB_URL } from '@/features/polymarket/constants';

/**
 * Reads public market details such as the fee schedule and minimum order size
 * directly from the CLOB, without initializing a signing wallet.
 */
export const polymarketClobDataClient = new ClobClient({
  host: POLYMARKET_CLOB_URL,
  chain: Chain.POLYGON,
});
