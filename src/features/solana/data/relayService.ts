import { RAINBOW_RELAY_API_KEY, RAINBOW_RELAY_QUOTE_SIGNER, RAINBOW_RELAY_URL } from 'react-native-dotenv';
import { getAddress } from 'viem';

import { createRelayService, type RelayServiceClient } from '@rainbow-me/solana-sdk';

let relayService: RelayServiceClient | undefined;

/** Status recovery must work without unlocking or selecting the submitting account. */
export function getRelayV2Service(): RelayServiceClient {
  relayService ??= createRelayService({
    // Christian's Solana testing uses the Cloudflare reference relay; keep the production relay setting independent.
    apiKey: RAINBOW_RELAY_API_KEY,
    baseUrl: RAINBOW_RELAY_URL,
    relayDomain: {
      environment: 'production',
      relayId: 'rainbow-relay',
      relayVersion: 2n,
      prepareSigner: getAddress(RAINBOW_RELAY_QUOTE_SIGNER),
    },
  });
  return relayService;
}
