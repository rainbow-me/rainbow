import React from 'react';

import { CoinRow } from '@/__swaps__/screens/Swap/components/CoinRow';
import { useSwapContext } from '@/__swaps__/screens/Swap/providers/swap-provider';
import { Box } from '@/design-system';
import { toEvmSwapAsset, toSwapFavoriteAsset } from '@/features/solana/data/swapAsset';
import { selectSolanaSwap } from '@/features/solana/data/swapSelection';

import { useSolanaSwapOptions } from './useSolanaSwapOptions';

export function SolanaSwapOptions({ output }: { output: boolean }) {
  const { options } = useSolanaSwapOptions(output);
  const { internalSelectedInputAsset, internalSelectedOutputAsset, SwapInputController } = useSwapContext();
  if (!options.length) return null;
  return (
    <Box paddingVertical="10px">
      {options.map(asset => (
        <CoinRow
          key={asset.id}
          asset={toSwapFavoriteAsset(asset)}
          subtitle={`${asset.symbol} · ${asset.network}`}
          explorerType="token"
          output={output}
          onPress={() => {
            const input = internalSelectedInputAsset.value;
            const selectedOutput = internalSelectedOutputAsset.value;
            selectSolanaSwap({
              inputAsset: output ? (input ? toEvmSwapAsset(input) : null) : asset,
              outputAsset: output ? asset : selectedOutput ? toEvmSwapAsset(selectedOutput) : null,
              amount: output && input ? String(SwapInputController.inputValues.value.inputAmount || '0') : '0',
            });
          }}
        />
      ))}
    </Box>
  );
}
