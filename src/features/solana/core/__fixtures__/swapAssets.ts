import { address } from '@solana/addresses';

import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { ChainId } from '@/features/network/types/backendNetworks';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

// Execution tests must not depend on the UI's token defaults.
export const BONK = address('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
export const SOLANA_USDC = address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
const SEARCH_METADATA = { highLiquidity: false, isRainbowCurated: false, isVerified: true };

export const TEST_SWAP_ASSETS = {
  'base-eth': {
    ...SEARCH_METADATA,
    address: 'eth',
    chainId: ChainId.base,
    uniqueId: 'eth_8453',
    name: 'Ethereum',
    symbol: 'ETH',
    decimals: 18,
    isNativeAsset: true,
    networks: { [ChainId.base]: { address: 'eth', decimals: 18 } },
  },
  'mainnet-eth': {
    ...SEARCH_METADATA,
    address: 'eth',
    chainId: ChainId.mainnet,
    uniqueId: 'eth_1',
    name: 'Ethereum',
    symbol: 'ETH',
    decimals: 18,
    isNativeAsset: true,
    networks: { [ChainId.mainnet]: { address: 'eth', decimals: 18 } },
  },
  'base-usdc': {
    ...SEARCH_METADATA,
    address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    chainId: ChainId.base,
    uniqueId: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913_8453',
    name: 'USD Coin',
    symbol: 'USDC',
    decimals: 6,
    isNativeAsset: false,
    networks: { [ChainId.base]: { address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 } },
  },
  'sol': {
    ...SEARCH_METADATA,
    address: NATIVE_SOL_ADDRESS,
    chainId: SOLANA_CHAIN_ID,
    uniqueId: `${NATIVE_SOL_ADDRESS}_${SOLANA_CHAIN_ID}`,
    name: 'Solana',
    symbol: 'SOL',
    decimals: 9,
    isNativeAsset: true,
    networks: { [SOLANA_CHAIN_ID]: { address: NATIVE_SOL_ADDRESS, decimals: 9 } },
  },
  'usdc': {
    ...SEARCH_METADATA,
    address: SOLANA_USDC,
    chainId: SOLANA_CHAIN_ID,
    uniqueId: `${SOLANA_USDC}_${SOLANA_CHAIN_ID}`,
    name: 'USD Coin',
    symbol: 'USDC',
    decimals: 6,
    isNativeAsset: false,
    networks: { [SOLANA_CHAIN_ID]: { address: SOLANA_USDC, decimals: 6 } },
  },
  'bonk': {
    ...SEARCH_METADATA,
    address: BONK,
    chainId: SOLANA_CHAIN_ID,
    uniqueId: `${BONK}_${SOLANA_CHAIN_ID}`,
    name: 'Bonk',
    symbol: 'BONK',
    decimals: 5,
    isNativeAsset: false,
    networks: { [SOLANA_CHAIN_ID]: { address: BONK, decimals: 5 } },
  },
} as const satisfies Record<string, SwapTokenListAsset>;
export const SOLANA_SWAP_OUTPUTS = [TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, TEST_SWAP_ASSETS.bonk] as const;
