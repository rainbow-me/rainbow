import { address } from '@solana/addresses';

import { SOL, solanaToken, type SolanaSwapAsset, type SwapAsset } from '@/features/solana/core/swap';

const BONK = address('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
const SOLANA_USDC = address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');

export const SWAP_ASSETS = {
  sol: { id: 'sol', isVerified: true, chain: 'solana', name: 'Solana', symbol: 'SOL', network: 'Solana', decimals: 9, asset: SOL },
  usdc: {
    id: 'usdc',
    isVerified: true,
    chain: 'solana',
    name: 'USD Coin',
    symbol: 'USDC',
    network: 'Solana',
    decimals: 6,
    asset: solanaToken(SOLANA_USDC),
  },
  bonk: { id: 'bonk', chain: 'solana', name: 'Bonk', symbol: 'BONK', network: 'Solana', decimals: 5, asset: solanaToken(BONK) },
} as const satisfies Record<string, SwapAsset>;
export const SOLANA_SWAP_OUTPUTS: readonly SolanaSwapAsset[] = [SWAP_ASSETS.sol, SWAP_ASSETS.usdc, SWAP_ASSETS.bonk];
