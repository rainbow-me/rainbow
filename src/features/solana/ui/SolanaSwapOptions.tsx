import React from 'react';

import { useSwapContext } from '@/__swaps__/screens/Swap/providers/swap-provider';
import { Box } from '@/design-system';
import { toEvmSwapAsset } from '@/features/solana/data/evmSwapAsset';
import { selectSolanaSwap } from '@/features/solana/data/swapSelection';
import { SolanaSwapTokenRow } from '@/features/solana/ui/SolanaSwapTokenRow';

import { useSolanaSwapOptions } from './useSolanaSwapOptions';

export function SolanaSwapOptions({ output }: { output: boolean }) {
  const { options } = useSolanaSwapOptions(output);
  const { internalSelectedInputAsset, internalSelectedOutputAsset, SwapInputController } = useSwapContext();
  if (!options.length) return null;
  return (
    <Box paddingVertical="10px">
      {options.map(asset => (
        <SolanaSwapTokenRow
          key={asset.id}
          token={asset}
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
