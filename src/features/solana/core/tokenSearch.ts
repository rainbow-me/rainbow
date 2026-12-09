import { address } from '@solana/addresses';

import { getTokenSearchItems, isSupportedSearchToken, type TokenSearchResult } from '@/features/token-search/core/tokenSearch';

import { isSolanaAddress } from './address';
import { SOLANA_MAINNET_CHAIN } from './chainId';
import { SOL, solanaToken, type SolanaSwapAsset } from './swap';

export function parseSolanaSearchResults(result: TokenSearchResult): SolanaSwapAsset[] {
  const assets = new Map<string, SolanaSwapAsset>();
  const prefix = `${SOLANA_MAINNET_CHAIN}/`;
  for (const { token } of getTokenSearchItems(result)) {
    if (!isSupportedSearchToken(token)) continue;
    for (const instance of token.instances ?? []) {
      if (typeof instance.assetId !== 'string' || !instance.assetId.startsWith(prefix)) continue;
      const [kind, mint, extra] = instance.assetId.slice(prefix.length).split(':');
      if (extra !== undefined || typeof mint !== 'string' || !isSolanaAddress(mint)) continue;
      const sdkMint = address(mint);
      const native = kind === 'native';
      if (native ? mint !== 'So11111111111111111111111111111111111111111' : kind !== 'token') continue;
      const decimals = native ? 9 : (instance.decimals ?? 0);
      if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) continue;
      const id = mint;
      if (assets.has(id)) continue;
      assets.set(id, {
        id,
        chain: 'solana',
        network: 'Solana',
        name: token.name || token.symbol,
        symbol: token.symbol,
        decimals,
        iconUrl: token.iconUrl,
        isVerified: token.verification === 'VERIFICATION_STATUS_VERIFIED',
        asset: native ? SOL : solanaToken(sdkMint),
      });
    }
  }
  return [...assets.values()];
}
