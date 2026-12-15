import { type ChainId } from '@/features/network/types/backendNetworks';

export enum RequestSource {
  WALLETCONNECT = 'walletconnect',
  BROWSER = 'browser',
  MOBILE_WALLET_PROTOCOL = 'mobile-wallet-protocol',
}

export interface RequestData {
  dappName: string;
  imageUrl: string | undefined;
  address: string;
  chainId: ChainId;
  dappUrl: string;
  payload: {
    method: string;
    params?: any[];
  };
}
