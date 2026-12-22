import React, { act } from 'react';

import { createBaseStore } from '@storesjs/stores';
import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, expect, it, vi } from 'vitest';

import { type ParsedAddressAsset } from '@/entities/tokens';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { type ExtendedState } from '../core/RawRecyclerList';
import FastBalanceCoinRow from './FastBalanceCoinRow';

const spies = vi.hoisted(() => ({
  icon: vi.fn((_props: { chainId: number; symbol: string; color?: string }) => null),
  liveText: vi.fn((_props: { fallback: string }) => null),
  navigate: vi.fn(),
}));
vi.mock('@/components/animations/ButtonPressAnimation', () => ({
  ButtonPressAnimation: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock('@/components/coin-icon/CoinIconIndicator', () => ({ default: () => null }));
vi.mock('@/components/coin-icon/RainbowCoinIcon', () => ({ default: spies.icon }));
vi.mock('@/components/icons', () => ({ Icon: () => null }));
vi.mock('@/components/live-token-text/LiveTokenText', () => ({ LiveTokenText: spies.liveText }));
vi.mock('@/design-system', () => ({ Text: () => null }));
vi.mock('@/design-system/utils/opacity', () => ({ opacity: (color: string) => color }));
vi.mock('@/features/token/ui/utils/formatLiquidityCappedBalance', () => ({ formatLiquidityCappedBalance: vi.fn() }));
vi.mock('@/hooks/useCoinListEditOptions', () => ({ useCoinListFinishEditingOptions: () => ({ selectedItems: [] }) }));
vi.mock('@/navigation/Navigation', () => ({ default: { handleAction: spies.navigate } }));
vi.mock('@/navigation/routesNames', () => ({ default: { EXPANDED_ASSET_SHEET_V2: 'ExpandedAssetSheet' } }));
vi.mock('@/state/liveTokens/selectors', () => ({ select24hChange: vi.fn() }));
vi.mock('@/styles', () => ({ borders: { buildCircleAsObject: () => ({}) }, padding: { object: () => ({}) }, colors: {}, shadow: {} }));
vi.mock('@/features/currency/utils/nativeDisplay', () => ({ convertAmountToNativeDisplay: (value: string) => `$${value}` }));
vi.mock('@/hooks/useAccountAsset', () => ({
  default: (id: string | undefined) => evmStore(state => (id ? state[id] : undefined)),
}));
vi.mock('@/state/assets/userAssets', () => ({ useUserAssetsStore: {} }));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({
  useSolanaWalletBalances: (
    selector: (value: { data: { balances: Map<string, SolanaBalance> } }) => unknown,
    equalityFn: (a: unknown, b: unknown) => boolean
  ) => solanaStore(selector, equalityFn),
  selectSolanaBalance: (state: { data: { balances: Map<string, SolanaBalance> } }, id: string) => state.data.balances.get(id),
}));

const evmStore = createBaseStore<Record<string, ParsedAddressAsset>>(() => ({}));
const solanaStore = createBaseStore(() => ({ data: { balances: new Map<string, SolanaBalance>() } }));
const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
const { register } = await vi.importActual<
  typeof import('react-native/types_generated/Libraries/Renderer/shims/ReactNativeViewConfigRegistry')
>('react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry');
register('RCTView', () => ({ uiViewClassName: 'RCTView', validAttributes: {} }));
const extendedState = {
  nativeCurrency: 'USD',
  nativeCurrencySymbol: '$',
  theme: { colors: {}, isDarkMode: false },
  hiddenAssets: new Set(),
  pinnedCoins: {},
  isCoinListEdited: false,
} as unknown as ExtendedState;
const solId = `${NATIVE_SOL_ADDRESS}_${SOLANA_CHAIN_ID}` as SolanaBalance['uniqueId'];
const sol: SolanaBalance = {
  assetId: solId,
  address: NATIVE_SOL_ADDRESS,
  chainId: SOLANA_CHAIN_ID,
  isNativeAsset: true,
  uniqueId: solId,
  name: 'Solana',
  symbol: 'SOL',
  balance: { amount: '2', display: '2.00 SOL' },
  decimals: 9,
  native: { balance: { amount: '20', display: `$${'20'}` } },
};
const eth = {
  uniqueId: 'eth_1',
  address: 'eth',
  chainId: 1,
  name: 'Ethereum',
  symbol: 'ETH',
  native: { balance: { display: '$10' } },
} as ParsedAddressAsset;

function render(uniqueId: string) {
  act(() => renderer.render(<FastBalanceCoinRow uniqueId={uniqueId} extendedState={extendedState} />, 101, undefined, undefined));
}
function displayed() {
  return { icon: spies.icon.mock.lastCall?.[0], fallbacks: spies.liveText.mock.calls.slice(-2).map(([props]) => props.fallback) };
}
afterEach(() => act(() => renderer.unmountComponentAtNode(101)));

it('reuses one mounted row across EVM, Solana, missing data and back to EVM', () => {
  evmStore.setState({ eth_1: eth });
  solanaStore.setState({ data: { balances: new Map([[solId, sol]]) } });
  render('eth_1');
  expect(displayed()).toMatchObject({ icon: { chainId: 1, symbol: 'ETH' }, fallbacks: ['$10', '-'] });
  render(solId);
  expect(displayed()).toMatchObject({ icon: { chainId: SOLANA_CHAIN_ID, symbol: 'SOL' }, fallbacks: ['$20', '-'] });
  const renders = spies.icon.mock.calls.length;
  act(() => solanaStore.setState({ data: { balances: new Map([[solId, structuredClone(sol)]]) } }));
  expect(spies.icon).toHaveBeenCalledTimes(renders);
  act(() => evmStore.setState({ eth_1: { ...eth, symbol: 'CHANGED' } }));
  expect(spies.icon).toHaveBeenCalledTimes(renders);
  act(() => solanaStore.setState({ data: { balances: new Map() } }));
  expect(displayed()).toMatchObject({ icon: { symbol: '' }, fallbacks: ['$0.00', '-'] });
  act(() =>
    solanaStore.setState({ data: { balances: new Map([[solId, { ...sol, native: { balance: { amount: '30', display: `$${'30'}` } } }]]) } })
  );
  expect(displayed().fallbacks).toEqual(['$30', '-']);
  render('eth_1');
  expect(displayed()).toMatchObject({ icon: { chainId: 1, symbol: 'CHANGED' }, fallbacks: ['$10', '-'] });
  render('missing_1');
  expect(displayed()).toMatchObject({ icon: { symbol: '' }, fallbacks: ['$0.00', '-'] });
});

it('updates a mounted Solana icon when only its backend colors change', () => {
  solanaStore.setState({ data: { balances: new Map([[solId, { ...sol, colors: { primary: '#9945FF' } }]]) } });
  render(solId);
  expect(displayed().icon?.color).toBe('#9945FF');
  act(() => solanaStore.setState({ data: { balances: new Map([[solId, { ...sol, colors: { primary: '#2775CA' } }]]) } }));
  expect(displayed().icon?.color).toBe('#2775CA');
  act(() => solanaStore.setState({ data: { balances: new Map([[solId, sol]]) } }));
  expect(displayed().icon?.color).toBeUndefined();
});

it('preserves the backend holding valuation independently of unit price', () => {
  solanaStore.setState({
    data: {
      balances: new Map([
        [
          solId,
          {
            ...sol,
            native: { balance: { amount: '1', display: '$1' }, price: { amount: 100, display: '$100' } },
          },
        ],
      ]),
    },
  });
  render(solId);
  expect(displayed().fallbacks[0]).toBe('$1');
});
