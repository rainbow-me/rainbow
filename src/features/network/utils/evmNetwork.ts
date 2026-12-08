import { type Chain } from 'viem';
import { mainnet } from 'viem/chains';

import { RainbowError } from '@/logger';

import { useBackendNetworksStore } from '../stores/backendNetworksStore';
import { type ChainId } from '../types/backendNetworks';
import { type SupportedBackendNetwork } from '../types/supportedBackendNetwork';
import { isEvmChainId } from '../types/supportedChainId';

export function isEvmNetwork(network: SupportedBackendNetwork): network is SupportedBackendNetwork<ChainId> {
  return isEvmChainId(network.id);
}

export function getEvmNetwork(chainId: ChainId): SupportedBackendNetwork<ChainId> {
  if (!isEvmChainId(chainId)) throw new RainbowError(`Ethereum client cannot use network ${chainId}`);
  return useBackendNetworksStore.getState().getDefaultChains()[chainId];
}

/** Viem-specific contract configuration belongs at the EVM client boundary. */
export function getViemChain(chainId: ChainId): Chain {
  const network = getEvmNetwork(chainId);
  return network && { ...network, contracts: chainId === mainnet.id ? mainnet.contracts : undefined };
}

export function getEvmChainIdByName(name: string): ChainId | undefined {
  const chainId = useBackendNetworksStore.getState().getChainsIdByName()[name];
  return isEvmChainId(chainId) ? chainId : undefined;
}
