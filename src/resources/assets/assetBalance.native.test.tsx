import React, { act } from 'react';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, expect, it, vi } from 'vitest';

import { type ParsedSearchAsset } from '@/__swaps__/types/assets';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { getAssetBalance, useAssetBalance, type AssetBalance, type AssetBalanceReference } from './assetBalance';
import { getAssetHolding } from './assetHolding';

vi.mock('@/state/assets/userAssets', () => ({
  useUserAssetsStore: Object.assign(
    (selector: (state: ReturnType<typeof evm.getState>) => unknown, equality: (a: unknown, b: unknown) => boolean) =>
      evm(selector, equality),
    { getState: () => evm.getState() }
  ),
}));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({
  selectSolanaBalance: (state: ReturnType<typeof solana.getState>, id: string) => state.data?.balances.get(id),
  useSolanaWalletBalances: Object.assign(
    (selector: (state: ReturnType<typeof solana.getState>) => unknown, equality: (a: unknown, b: unknown) => boolean) =>
      solana(selector, equality),
    { getState: () => solana.getState() }
  ),
}));
const evm = createBaseStore(() => ({
  assets: {} as Record<string, ParsedSearchAsset>,
  getUserAsset: (id: string) => evm.getState().assets[id],
}));
const solana = createBaseStore(() => ({ data: undefined as { balances: Map<string, SolanaBalance> } | undefined }));
const polygonId = '0x0000000000000000000000000000000000001010_137';
const solId = `${NATIVE_SOL_ADDRESS}_${SOLANA_CHAIN_ID}`;
const holding = {
  symbol: 'SOL',
  balance: { amount: '2', display: '2 SOL' },
  native: { balance: { amount: '20', display: '$20' }, price: { amount: 100, display: '$100.00' } },
} as SolanaBalance;
const eth = {
  chainId: 1,
  symbol: 'ETH',
  balance: { amount: '3', display: '3 ETH' },
  native: { price: { amount: 5 } },
} as ParsedSearchAsset;
const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
let latest: AssetBalance | undefined;
let renders = 0;
function Probe({ asset }: { asset: AssetBalanceReference | null }) {
  latest = useAssetBalance(asset);
  renders++;
  return null;
}
function render(asset: AssetBalanceReference | null) {
  act(() => renderer.render(<Probe asset={asset} />, 121, undefined, undefined));
}
afterEach(() => act(() => renderer.unmountComponentAtNode(121)));

it('selects EVM/native and Solana balances, preserves case, and ignores unrelated holdings updates', () => {
  evm.setState({ assets: { eth_1: eth, [polygonId]: { ...eth, chainId: 137 } } });
  solana.setState({ data: { balances: new Map([[solId, holding]]) } });
  expect(getAssetHolding('ETH_1')).toBe(eth);
  expect(getAssetHolding(solId)).toBe(holding);
  expect(getAssetHolding(undefined)).toBeUndefined();
  render({ uniqueId: 'eth_1' });
  expect(latest).toMatchObject({ balance: { amount: '3' }, nativePrice: 5 });
  expect(getAssetBalance({ uniqueId: 'eth_1' })).toEqual(latest);
  render({ uniqueId: solId });
  expect(latest).toMatchObject({ balance: { amount: '2' }, nativePrice: 100 });
  const count = renders;
  act(() => evm.setState({ assets: { eth_1: { ...eth, balance: { amount: '4', display: '4 ETH' } } } }));
  act(() => solana.setState({ data: { balances: new Map([[solId, structuredClone(holding)]]) } }));
  expect(renders).toBe(count);
  act(() => solana.setState({ data: { balances: new Map([[solId, { ...holding, balance: { amount: '4', display: '4 SOL' } }]]) } }));
  expect(latest).toMatchObject({ balance: { amount: '4' }, nativePrice: 100 });
  const beforePriceUpdate = renders;
  act(() =>
    solana.setState({
      data: {
        balances: new Map([
          [
            solId,
            {
              ...holding,
              balance: { amount: '4', display: '4 SOL' },
              native: { ...holding.native, price: { amount: 120, display: '$120.00' } },
            },
          ],
        ]),
      },
    })
  );
  expect(renders).toBe(beforePriceUpdate + 1);
  expect(latest?.nativePrice).toBe(120);
  expect(getAssetBalance({ uniqueId: solId })).toEqual(latest);
  expect(getAssetBalance({ uniqueId: solId.toLowerCase() })).toBeUndefined();
  render({ uniqueId: 'eth_1' });
  expect(latest?.balance.amount).toBe('4');
  evm.setState({ assets: { [polygonId]: { ...eth, chainId: 137 } } });
  render({ uniqueId: polygonId });
  expect(latest?.balance.amount).toBe('3');
  expect(getAssetBalance({ uniqueId: polygonId })).toEqual(latest);
  expect(getAssetBalance({ uniqueId: 'eth_137' })).toBeUndefined();
});

it('clears unavailable account/currency data and restores cached data without inventing prices', () => {
  solana.setState({ data: { balances: new Map([[solId, holding]]) } });
  render({ uniqueId: solId });
  act(() => solana.setState({ data: undefined }));
  expect(latest).toBeUndefined();
  act(() => solana.setState({ data: { balances: new Map() } }));
  expect(latest).toBeUndefined();
  act(() => solana.setState({ data: { balances: new Map([[solId, holding]]) } }));
  expect(latest?.nativePrice).toBe(100);
  act(() => solana.setState({ data: { balances: new Map([[solId, { ...holding, native: { balance: { display: '-' } } }]]) } }));
  expect(latest?.nativePrice).toBeUndefined();
  evm.setState({ assets: { eth_1: { ...eth, native: { balance: { amount: '15', display: '$15' } } } } });
  render({ uniqueId: 'eth_1' });
  expect(latest?.nativePrice).toBeUndefined();
  render(null);
  expect(latest).toBeUndefined();
});

it.each([undefined, 0, 100])('reads unit price %s even with zero holdings and no valuation', amount => {
  solana.setState({
    data: {
      balances: new Map([
        [
          solId,
          {
            ...holding,
            balance: { amount: '0', display: '0 SOL' },
            native: { balance: { display: '-' }, price: amount === undefined ? undefined : { amount, display: `$${amount}` } },
          },
        ],
      ]),
    },
  });
  render({ uniqueId: solId });
  expect(latest?.nativePrice).toBe(amount);
  expect(getAssetBalance({ uniqueId: solId })).toEqual(latest);
});
