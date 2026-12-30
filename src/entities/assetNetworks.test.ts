import { expect, expectTypeOf, it } from 'vitest';

import { type AddressOrEth } from '@/__swaps__/types/assets';
import { ChainId } from '@/features/network/types/backendNetworks';
import { WRAPPED_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { getEvmAssetNetwork, type AssetNetworks } from './assetNetworks';

it('narrows an EVM lookup without copying or removing cross-chain deployments', () => {
  const networks: AssetNetworks = {
    [ChainId.base]: { address: 'eth', decimals: 18 },
    [SOLANA_CHAIN_ID]: { address: WRAPPED_SOL_ADDRESS, decimals: 9 },
  };
  const evm = getEvmAssetNetwork(networks, ChainId.base);
  expectTypeOf(evm?.address).toEqualTypeOf<AddressOrEth | undefined>();
  expect(evm).toBe(networks[ChainId.base]);
  expect(getEvmAssetNetwork(networks, SOLANA_CHAIN_ID)).toBeUndefined();
  expect(networks[SOLANA_CHAIN_ID]?.address).toBe(WRAPPED_SOL_ADDRESS);
});

it('preserves absence for missing maps and missing deployments', () => {
  expect(getEvmAssetNetwork(undefined, ChainId.base)).toBeUndefined();
  expect(getEvmAssetNetwork({}, ChainId.base)).toBeUndefined();
});
