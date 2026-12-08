import { RPC_PROXY_API_KEY } from '@/env';

import { type BackendNetwork } from '../types/backendNetworks';
import { type SupportedBackendNetwork } from '../types/supportedBackendNetwork';
import { isEvmChainId, type SupportedChainId } from '../types/supportedChainId';

const proxyBackendNetworkRpcEndpoint = (endpoint: string) => {
  return `${endpoint}${RPC_PROXY_API_KEY}`;
};

export function transformBackendNetworkToChain(network: BackendNetwork<SupportedChainId>): SupportedBackendNetwork {
  if (!network) {
    throw new Error('Invalid network data');
  }
  const id = parseInt(network.id, 10) as SupportedChainId;
  const defaultRpcUrl = network.defaultRPC
    ? isEvmChainId(id)
      ? proxyBackendNetworkRpcEndpoint(network.defaultRPC.url)
      : network.defaultRPC.url
    : undefined;

  return {
    id,
    name: network.label,
    testnet: network.testnet,
    nativeCurrency: {
      name: network.nativeAsset.name,
      symbol: network.nativeAsset.symbol,
      decimals: network.nativeAsset.decimals,
    },
    rpcUrls: defaultRpcUrl
      ? {
          default: {
            http: [defaultRpcUrl],
          },
          public: {
            http: [defaultRpcUrl],
          },
        }
      : undefined,
    blockExplorers: {
      default: {
        url: network.defaultExplorer.url,
        name: network.defaultExplorer.label,
      },
    },
  };
}

export function transformBackendNetworksToChains(networks?: BackendNetwork<SupportedChainId>[]): SupportedBackendNetwork[] {
  if (!networks) {
    return [];
  }
  return networks.map(network => transformBackendNetworkToChain(network));
}

export function filterSupportedNetworks(networks: BackendNetwork<SupportedChainId>[]): BackendNetwork<SupportedChainId>[] {
  return networks.filter(network => !network.internal);
}
