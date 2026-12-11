import { PLATFORM_API_KEY, PLATFORM_BASE_URL } from 'react-native-dotenv';

import { type SupportedCurrencyKey } from '@/features/currency/supportedCurrencies';
import { type SolanaAddress } from '@/features/solana/core/address';
import { parseSolanaBalances, solanaBalanceAccountId } from '@/features/solana/core/balances';
import { RainbowFetchClient } from '@/framework/data/http/rainbowFetch';
import { logger, RainbowError } from '@/logger';

// Independent of the existing v1 client and its production consumers.
const client = new RainbowFetchClient({
  baseURL: `${PLATFORM_BASE_URL}/v2`,
  headers: { Authorization: `Bearer ${PLATFORM_API_KEY}` },
});

export async function fetchSolanaBalances(address: SolanaAddress, currency: SupportedCurrencyKey, abortController: AbortController | null) {
  try {
    const { data } = await client.post<unknown>(
      '/balances/GetBalances',
      {
        accounts: [solanaBalanceAccountId(address)],
        currency,
      },
      { abortController }
    );
    return parseSolanaBalances(data, address, currency);
  } catch (error) {
    if (abortController?.signal.aborted && error instanceof Error && error.name === 'AbortError') return null;
    logger.error(new RainbowError('[solanaBalances]: Failed to fetch balances', error));
  }
  return null;
}
