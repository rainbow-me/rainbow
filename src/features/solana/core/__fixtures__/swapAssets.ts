import { address } from '@solana/addresses';

import { ChainId } from '@/features/network/types/backendNetworks';
import { SOL, solanaToken, type SolanaSwapAsset, type SwapAsset } from '@/features/solana/core/swap';

// Execution tests must not depend on the UI's token defaults.
export const BONK = address('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
export const SOLANA_USDC = address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');

export const TEST_SWAP_ASSETS = {
  'base-eth': {
    id: 'base-eth',
    chain: 'evm',
    name: 'Ethereum',
    symbol: 'ETH',
    network: 'Base',
    decimals: 18,
    asset: { location: 'evm', kind: 'native', chainId: ChainId.base },
  },
  'mainnet-eth': {
    id: 'eth_1',
    chain: 'evm',
    name: 'Ethereum',
    symbol: 'ETH',
    network: 'Ethereum',
    decimals: 18,
    asset: { location: 'evm', kind: 'native', chainId: ChainId.mainnet },
  },
  'base-usdc': {
    id: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913_8453',
    chain: 'evm',
    name: 'USD Coin',
    symbol: 'USDC',
    network: 'Base',
    decimals: 6,
    asset: { location: 'evm', kind: 'erc20', chainId: ChainId.base, address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' },
  },
  'sol': { id: 'sol', isVerified: true, chain: 'solana', name: 'Solana', symbol: 'SOL', network: 'Solana', decimals: 9, asset: SOL },
  'usdc': {
    id: 'usdc',
    isVerified: true,
    chain: 'solana',
    name: 'USD Coin',
    symbol: 'USDC',
    network: 'Solana',
    decimals: 6,
    asset: solanaToken(SOLANA_USDC),
  },
  'bonk': { id: 'bonk', chain: 'solana', name: 'Bonk', symbol: 'BONK', network: 'Solana', decimals: 5, asset: solanaToken(BONK) },
} as const satisfies Record<string, SwapAsset>;
export const SOLANA_SWAP_OUTPUTS: readonly SolanaSwapAsset[] = [TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, TEST_SWAP_ASSETS.bonk];
