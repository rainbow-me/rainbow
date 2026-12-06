import { isString } from 'lodash';

import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { openInBrowser } from '@/utils/openInBrowser';

const SOLSCAN = { name: 'Solscan', url: 'https://solscan.io' };

function explorer(chainId: SupportedChainId) {
  return chainId === SOLANA_CHAIN_ID ? SOLSCAN : useBackendNetworksStore.getState().getDefaultChains()[chainId]?.blockExplorers?.default;
}

export function getBlockExplorer({ chainId }: { chainId: SupportedChainId }) {
  return explorer(chainId)?.name || 'etherscan';
}

export function openAddressInBlockExplorer({ address, chainId }: { address: string; chainId: SupportedChainId }) {
  openInBrowser(`${explorer(chainId)?.url}/${chainId === SOLANA_CHAIN_ID ? 'account' : 'address'}/${address}`);
}

export function openTokenInBlockExplorer({ address, chainId }: { address: string; chainId: SupportedChainId }) {
  if (!isString(address)) return;
  openInBrowser(`${explorer(chainId)?.url}/token/${address}`);
}
