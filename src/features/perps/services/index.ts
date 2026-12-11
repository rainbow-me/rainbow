import { createDerivedStore } from '@storesjs/stores';
import { isAddress } from 'viem';

import { RainbowError } from '@/logger';
import { useWalletsStore } from '@/state/wallets/walletsStore';

import { HyperliquidAccountClient } from './hyperliquid-account-client';
import { HyperliquidExchangeClient } from './hyperliquid-exchange-client';

const NO_ACCOUNT = Object.freeze({ accountClient: null, address: null, exchangeClient: null });

export const useHyperliquidClients = createDerivedStore(
  $ => {
    const address = $(useWalletsStore).accountAddress;
    // accountAddress is '' until a wallet is loaded and an account is selected
    if (!isAddress(address, { strict: false })) return NO_ACCOUNT;

    const accountClient = new HyperliquidAccountClient(address);

    return {
      accountClient,
      address,
      exchangeClient: new HyperliquidExchangeClient(accountClient, address),
    };
  },
  { lockDependencies: true }
);

export function getHyperliquidAccountClient(): HyperliquidAccountClient {
  const { accountClient } = useHyperliquidClients.getState();
  if (!accountClient) throw new RainbowError('[HyperliquidClients] No account address');
  return accountClient;
}

export function getHyperliquidExchangeClient(): HyperliquidExchangeClient {
  const { exchangeClient } = useHyperliquidClients.getState();
  if (!exchangeClient) throw new RainbowError('[HyperliquidClients] No account address');
  return exchangeClient;
}
