import React, { act } from 'react';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, expect, it, vi } from 'vitest';

import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import useAccountAsset from './useAccountAsset';
import { useWalletAsset } from './useWalletAsset';

vi.mock('./useAccountAsset', () => ({ default: vi.fn() }));
vi.mock('@/state/assets/userAssets', () => ({ useUserAssetsStore: {} }));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({
  selectSolanaBalance: (state: ReturnType<typeof solana.getState>, id: string) => state.data?.balances.get(id),
  useSolanaWalletBalances: Object.assign(
    (selector: (state: ReturnType<typeof solana.getState>) => unknown, equality: (a: unknown, b: unknown) => boolean) =>
      solana(selector, equality),
    { getState: () => solana.getState() }
  ),
}));
const solana = createBaseStore(() => ({ data: undefined as { balances: Map<string, SolanaBalance> } | undefined }));
const holding: SolanaBalance = {
  assetId: `solana:mainnet/token:${NATIVE_SOL_ADDRESS}`,
  uniqueId: `${NATIVE_SOL_ADDRESS}_${SOLANA_CHAIN_ID}`,
  address: NATIVE_SOL_ADDRESS,
  chainId: SOLANA_CHAIN_ID,
  decimals: 9,
  isNativeAsset: true,
  name: 'Solana',
  symbol: 'SOL',
  balance: { amount: '2', display: '2 SOL' },
  native: { balance: { amount: '20', display: '$20' }, price: { amount: 10, display: '$10' } },
};
const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
let latest: ReturnType<typeof useWalletAsset>;
let renders = 0;
function Probe({ id }: { id?: string }) {
  latest = useWalletAsset(id, 'USD');
  renders += 1;
  return null;
}
function render(id?: string) {
  act(() => renderer.render(<Probe id={id} />, 155, undefined, undefined));
}
afterEach(() => act(() => renderer.unmountComponentAtNode(155)));

it('preserves selected-holding updates, missing data and EVM routing as a row changes identity', () => {
  solana.setState({ data: { balances: new Map([[holding.uniqueId, holding]]) } });
  render(holding.uniqueId);
  expect(useAccountAsset).toHaveBeenLastCalledWith(undefined, 'USD');
  expect(latest).toMatchObject({ network: 'solana', native: { price: { amount: '10' }, balance: holding.native.balance } });
  const count = renders;
  act(() => solana.setState({ data: { balances: new Map([[holding.uniqueId, structuredClone(holding)]]) } }));
  expect(renders).toBe(count);
  act(() =>
    solana.setState({ data: { balances: new Map([[holding.uniqueId, { ...holding, balance: { amount: '3', display: '3 SOL' } }]]) } })
  );
  expect(latest?.balance?.amount).toBe('3');
  act(() => solana.setState({ data: undefined }));
  expect(latest).toBeUndefined();
  act(() => solana.setState({ data: { balances: new Map([[holding.uniqueId, holding]]) } }));
  expect(latest?.balance?.amount).toBe('2');
  render(holding.uniqueId.toLowerCase());
  expect(latest).toBeUndefined();
  render('eth_1');
  expect(useAccountAsset).toHaveBeenLastCalledWith('eth_1', 'USD');
  const evmRenderCount = renders;
  act(() => solana.setState({ data: undefined }));
  expect(renders).toBe(evmRenderCount);
  render();
  expect(latest).toBeUndefined();
  expect(useAccountAsset).toHaveBeenLastCalledWith(undefined, 'USD');
});
