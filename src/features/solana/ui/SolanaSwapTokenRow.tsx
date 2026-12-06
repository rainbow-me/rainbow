import React from 'react';

import { address } from '@solana/addresses';

import { CoinRowInfoButton, CoinRowView } from '@/__swaps__/screens/Swap/components/CoinRow';
import { CoinRowButton } from '@/__swaps__/screens/Swap/components/CoinRowButton';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { type SwapAsset } from '@/features/solana/core/swap';
import { ETH_ADDRESS } from '@/references/constants';
import { determineFavoriteAddressAndChain, toggleFavorite, useIsFavorite } from '@/resources/favorites';

const NATIVE_SOL_ADDRESS = address('So11111111111111111111111111111111111111111');

export function SolanaSwapTokenRow({
  token,
  balance,
  output,
  onPress,
}: {
  token: SwapAsset;
  balance?: string;
  output: boolean;
  onPress: () => void;
}) {
  const mint = token.asset.kind !== 'native' ? token.asset.address : undefined;
  const chainId = token.chain === 'evm' ? token.asset.chainId : SOLANA_CHAIN_ID;
  const favorite =
    token.chain === 'solana'
      ? ({
          address: token.asset.kind === 'native' ? NATIVE_SOL_ADDRESS : token.asset.address,
          chainId: SOLANA_CHAIN_ID,
          name: token.name,
          symbol: token.symbol,
          decimals: token.decimals,
          icon_url: token.iconUrl,
          isVerified: token.isVerified,
          isNativeAsset: token.asset.kind === 'native',
        } as const)
      : determineFavoriteAddressAndChain(
          token.asset.kind === 'native' ? ETH_ADDRESS : token.asset.address,
          token.mainnetAddress,
          token.asset.chainId
        );
  const favoriteAddress = 'address' in favorite ? favorite.address : favorite.addressToFetch;
  const favoriteChain = 'chainId' in favorite ? favorite.chainId : favorite.chainToFetchOn;
  const isFavorite = useIsFavorite(favoriteAddress, favoriteChain);
  return (
    <CoinRowView
      testID={`swap-token-${token.id}`}
      output={output}
      name={token.name}
      subtitle={`${output || !balance ? token.symbol : `${balance} ${token.symbol}`} · ${token.network}`}
      onPress={onPress}
      iconUrl={token.iconUrl}
      chainId={chainId}
      symbol={token.symbol}
      actions={
        output ? (
          <>
            {mint ? (
              <CoinRowInfoButton address={mint} chainId={chainId} isSupportedChain isVerified={token.isVerified} explorerType="token" />
            ) : (
              // Native assets have no token contract to copy or inspect.
              <CoinRowButton icon="􀅳" outline size="icon 14px" disabled />
            )}
            <CoinRowButton
              icon="􀋃"
              weight="black"
              color={isFavorite ? '#FFCB0F' : undefined}
              onPress={() => {
                if ('chainId' in favorite) void toggleFavorite(favorite);
                else void toggleFavorite(favorite.addressToFetch, favorite.chainToFetchOn);
              }}
            />
          </>
        ) : undefined
      }
    />
  );
}
