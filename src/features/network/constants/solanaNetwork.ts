import { address } from '@solana/addresses';

import { SOLANA_NETWORK_COLOR } from '@/features/solana/constants/networkAssets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { type BackendNetwork } from '../types/backendNetworks';

// shortcut: bundled until the backend networks endpoint includes Solana; backend data takes precedence.
export const SOLANA_NETWORK: BackendNetwork<typeof SOLANA_CHAIN_ID> = {
  id: String(SOLANA_CHAIN_ID),
  name: 'solana',
  label: 'Solana',
  colors: SOLANA_NETWORK_COLOR,
  icons: { badgeURL: '' },
  testnet: false,
  internal: false,
  opStack: false,
  defaultExplorer: {
    url: 'https://solscan.io',
    label: 'Solscan',
    transactionURL: 'https://solscan.io/tx/',
    tokenURL: 'https://solscan.io/token/',
  },
  defaultRPC: undefined,
  gasUnits: undefined,
  nativeAsset: {
    address: address('So11111111111111111111111111111111111111111'),
    name: 'Solana',
    symbol: 'SOL',
    decimals: 9,
    iconURL: '',
    colors: { primary: '#9945FF', fallback: '#9945FF', shadow: '#25E6B2' },
  },
  nativeWrappedAsset: {
    address: address('So11111111111111111111111111111111111111112'),
    name: 'Wrapped SOL',
    symbol: 'WSOL',
    decimals: 9,
    iconURL: '',
    colors: { primary: '#9945FF', fallback: '#9945FF', shadow: '#25E6B2' },
  },
  enabledServices: {
    meteorology: { enabled: false },
    notifications: { enabled: false },
    swap: { enabled: true, swap: true, swapExactOutput: false, bridge: true, bridgeExactOutput: false },
    addys: { approvals: false, transactions: false, assets: true, positions: false, interactionsWith: false },
    tokenSearch: { enabled: false },
    nftProxy: { enabled: false },
    sponsorship: { enabled: false },
    simulation: { enabled: false, bulk: false },
  },
};
