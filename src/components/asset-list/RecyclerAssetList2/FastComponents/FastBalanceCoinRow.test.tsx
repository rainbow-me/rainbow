import { address } from '@solana/addresses';
import { beforeEach, expect, it, vi } from 'vitest';

import { type SolanaAssetId } from '@/__swaps__/types/assets';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { type ExtendedState } from '../core/RawRecyclerList';
import FastBalanceCoinRow from './FastBalanceCoinRow';

const state = vi.hoisted(() => ({ balances: [] as SolanaBalance[], evmReads: vi.fn(), navigate: vi.fn(), toggle: vi.fn() }));
vi.mock('react', () => {
  const hooks = {
    memo: (component: unknown) => component,
    useCallback: (fn: unknown) => fn,
    useMemo: (fn: () => unknown) => fn(),
    useRef: (current: unknown) => ({ current }),
  };
  return { default: hooks, ...hooks };
});
vi.mock('react-native', () => ({ View: 'View', StyleSheet: { create: (styles: unknown) => styles } }));
vi.mock('@/components/animations/ButtonPressAnimation', () => ({ ButtonPressAnimation: 'Button' }));
vi.mock('@/components/coin-icon/CoinIconIndicator', () => ({ default: 'Indicator' }));
vi.mock('@/components/coin-icon/RainbowCoinIcon', () => ({ default: 'Icon' }));
vi.mock('@/components/icons', () => ({ Icon: 'Checkmark' }));
vi.mock('@/components/live-token-text/LiveTokenText', () => ({ LiveTokenText: 'LiveText' }));
vi.mock('@/design-system', () => ({ Text: 'Text' }));
vi.mock('@/design-system/utils/opacity', () => ({ opacity: (color: string) => color }));
vi.mock('@/features/network/types/backendNetworks', () => ({ ChainId: { mainnet: 1 } }));
vi.mock('@/features/token/ui/utils/formatLiquidityCappedBalance', () => ({ formatLiquidityCappedBalance: vi.fn() }));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({
  useSolanaWalletBalances: (selector: (value: unknown) => unknown) =>
    selector({ data: { balances: new Map(state.balances.map(balance => [balance.uniqueId, balance])) } }),
  selectSolanaBalance: (value: { data: { balances: Map<string, SolanaBalance> } }, id: string) => value.data.balances.get(id),
}));
vi.mock('@/hooks/useAccountAsset', () => ({ default: state.evmReads }));
vi.mock('@/state/assets/userAssets', () => ({ useUserAssetsStore: {} }));
vi.mock('@/hooks/useCoinListEditOptions', () => ({ useCoinListFinishEditingOptions: () => ({ selectedItems: [] }) }));
vi.mock('@/navigation/Navigation', () => ({ default: { handleAction: state.navigate } }));
vi.mock('@/navigation/routesNames', () => ({ default: { EXPANDED_ASSET_SHEET_V2: 'ExpandedAssetSheet' } }));
vi.mock('@/state/liveTokens/selectors', () => ({ select24hChange: vi.fn() }));
vi.mock('@/styles', () => ({
  borders: { buildCircleAsObject: () => ({}) },
  padding: { object: () => ({}) },
  colors: {},
  shadow: { buildAsObject: () => ({}) },
}));
vi.mock('@/helpers/utilities', async importOriginal => ({
  ...(await importOriginal<typeof import('@/helpers/utilities')>()),
  toSignificantDigits: ({ value }: { value: number }) => Number(value).toFixed(2),
}));
vi.mock('@/features/currency/utils/nativeDisplay', () => ({
  convertAmountToNativeDisplay: (value: string, currency: string) => `${currency} ${value}`,
}));

type Element = { type: unknown; props: { children?: unknown; [key: string]: unknown } };
function elements(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as Element;
  if (typeof element.type === 'function') return elements(element.type(element.props));
  return [element, ...elements(element.props.children)];
}
const id = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v_1399811149' as SolanaAssetId;
const balance: SolanaBalance = {
  assetId: id,
  address: address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'),
  chainId: SOLANA_CHAIN_ID,
  isNativeAsset: false,
  uniqueId: id,
  name: 'USD Coin',
  symbol: 'USDC',
  balance: { amount: '2', display: '2.00 USDC' },
  decimals: 6,
  native: { balance: { amount: '2', display: `USD ${'2'}` } },
  icon_url: 'https://example.com/usdc.png',
  relativeChange24h: 0,
};
const extendedState = (editing = false) =>
  ({
    nativeCurrency: 'USD',
    nativeCurrencySymbol: '$',
    theme: { colors: {}, isDarkMode: false },
    hiddenAssets: new Set(),
    pinnedCoins: {},
    isCoinListEdited: editing,
    toggleSelectedCoin: state.toggle,
  }) as unknown as ExtendedState;
beforeEach(() => {
  state.balances = [balance];
  state.evmReads.mockReset();
  state.navigate.mockReset();
  state.toggle.mockReset();
});
it('renders Solana through the shared row with numeric chain ID and balance fallbacks with EVM lookup disabled', () => {
  const row = elements(FastBalanceCoinRow({ uniqueId: id, extendedState: extendedState() }));
  expect(row.find(item => item.type === 'Icon')?.props).toMatchObject({ chainId: SOLANA_CHAIN_ID, symbol: 'USDC', icon: balance.icon_url });
  expect(row.filter(item => item.type === 'LiveText').map(item => item.props.fallback)).toEqual(['USD 2', '0.00%']);
  expect(row.some(item => item.type === 'Text' && item.props.children === '2.00 USDC')).toBe(true);
  expect(state.evmReads).toHaveBeenCalledWith(undefined, 'USD');
});
it('renders a missing Solana symbol as empty text, like EVM balance formatting', () => {
  state.balances = [{ ...balance, name: undefined, symbol: undefined, balance: { amount: '2', display: '2.00 ' } }];
  const row = elements(FastBalanceCoinRow({ uniqueId: id, extendedState: extendedState() }));
  expect(row.find(item => item.type === 'Icon')?.props.symbol).toBe('');
  expect(row.some(item => item.type === 'Text' && item.props.children === '2.00 ')).toBe(true);
});
it('selects Solana by its case-sensitive ID through both the checkbox and row', () => {
  const row = elements(FastBalanceCoinRow({ uniqueId: id, extendedState: extendedState(true) }));
  for (const button of row.filter(item => item.type === 'Button')) (button.props.onPress as () => void)();
  expect(state.toggle).toHaveBeenCalledTimes(2);
  expect(state.toggle).toHaveBeenCalledWith(id);
  expect(state.navigate).not.toHaveBeenCalled();
});
it('opens the shared expanded sheet with the case-sensitive mint and holding', () => {
  const row = elements(FastBalanceCoinRow({ uniqueId: id, extendedState: extendedState() }));
  (row.find(item => item.type === 'Button')?.props.onPress as () => void)();
  expect(state.navigate).toHaveBeenCalledWith(
    'ExpandedAssetSheet',
    expect.objectContaining({
      address: id.split('_')[0],
      chainId: SOLANA_CHAIN_ID,
      asset: expect.objectContaining({ decimals: 6, uniqueId: id, balance: { amount: '2', display: '2.00 USDC' } }),
    })
  );
});
it('preserves EVM lookup, normal navigation and edit selection', () => {
  const asset = { name: 'Ethereum', address: '0x1', chainId: 1 };
  state.evmReads.mockReturnValue(asset);
  let row = elements(FastBalanceCoinRow({ uniqueId: '0x1_1', extendedState: extendedState() }));
  (row.find(item => item.type === 'Button')?.props.onPress as () => void)();
  expect(state.evmReads).toHaveBeenCalledWith('0x1_1', 'USD');
  expect(state.navigate).toHaveBeenCalledWith('ExpandedAssetSheet', { asset, address: asset.address, chainId: 1 });
  state.navigate.mockClear();
  row = elements(FastBalanceCoinRow({ uniqueId: '0x1_1', extendedState: extendedState(true) }));
  (row.find(item => item.props.testID === 'balance-coin-row-Ethereum')?.props.onPress as () => void)();
  expect(state.toggle).toHaveBeenCalledWith('0x1_1');
  expect(state.navigate).not.toHaveBeenCalled();
});
it.each([
  ['1234.123456789', '1,234.123 SOL'],
  ['0.000001234567', '0.00000123 SOL'],
])('renders the preformatted Solana balance %s', (amount, display) => {
  state.balances = [{ ...balance, balance: { amount, display }, decimals: 9, symbol: 'SOL' }];
  const row = elements(FastBalanceCoinRow({ uniqueId: id, extendedState: extendedState() }));
  expect(row.some(item => item.type === 'Text' && item.props.children === display)).toBe(true);
  expect(state.balances[0].balance.amount).toBe(amount);
});

it('renders the balance for the current Solana asset ID', () => {
  state.balances.push({
    ...balance,
    assetId: 'other',
    uniqueId: `other_${SOLANA_CHAIN_ID}` as SolanaAssetId,
    name: 'Other',
    symbol: 'OTHER',
  });
  const row = elements(FastBalanceCoinRow({ uniqueId: `other_${SOLANA_CHAIN_ID}`, extendedState: extendedState() }));
  expect(row.find(item => item.type === 'Icon')?.props.symbol).toBe('OTHER');
});

it('preserves the underlying stock name and icon in the shared EVM row', () => {
  state.evmReads.mockReturnValue({ name: 'Tokenized Stock', underlyingStock: { name: 'Apple', iconUrl: 'https://example.com/apple.png' } });
  const row = elements(FastBalanceCoinRow({ uniqueId: '0x1_1', extendedState: extendedState() }));
  expect(row.find(item => item.type === 'Icon')?.props.icon).toBe('https://example.com/apple.png');
  expect(row.some(item => item.type === 'Text' && item.props.children === 'Apple')).toBe(true);
  expect(row.some(item => item.props.testID === 'balance-coin-row-Tokenized Stock')).toBe(true);
});

it.each([
  [undefined, '-'],
  [0, '0.00%'],
] as const)('renders Solana change %s as %s', (relativeChange24h, expected) => {
  state.balances = [{ ...balance, relativeChange24h }];
  const row = elements(FastBalanceCoinRow({ uniqueId: id, extendedState: extendedState() }));
  expect(row.filter(item => item.type === 'LiveText').map(item => item.props.fallback)).toEqual(['USD 2', expected]);
});

it.each([
  [{ primary: '#9945FF', fallback: '#14F195' }, '#9945FF'],
  [{ primary: '', fallback: '#2775CA' }, '#2775CA'],
  [undefined, undefined],
] as const)('passes Solana colors %j to the shared wallet icon', (colors, color) => {
  state.balances = [{ ...balance, colors }];
  const row = elements(FastBalanceCoinRow({ uniqueId: id, extendedState: extendedState() }));
  expect(row.find(item => item.type === 'Icon')?.props.color).toBe(color);
});
