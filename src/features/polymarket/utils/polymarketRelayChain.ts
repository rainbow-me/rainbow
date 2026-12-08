import { type Chain } from 'viem';

import { ChainId } from '@/features/network/types/backendNetworks';
import { getViemChain } from '@/features/network/utils/evmNetwork';
import { RainbowError } from '@/logger';

export function getPolymarketRelayChain(): Chain {
  const chain = getViemChain(ChainId.polygon);
  if (!chain) throw new RainbowError('[Polymarket] Polygon chain config is unavailable');
  return chain;
}
