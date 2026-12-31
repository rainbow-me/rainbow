import { beforeEach, expect, it, vi } from 'vitest';

import { ChartType } from '@/features/charts/types';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { BalanceSection } from './BalanceSection';

const state = vi.hoisted(() => ({
  chainId: 1399811149,
  chartType: 'line',
  unitPrice: '100',
  candlePrice: '500',
  cap: '',
  balanceDisplay: '$1.00',
  currency: 'USD',
  owned: true,
}));
vi.mock('react', () => {
  const hooks = { useMemo: (fn: () => unknown) => fn(), useCallback: (fn: unknown) => fn, useRef: (current: unknown) => ({ current }) };
  return { default: hooks, ...hooks };
});
vi.mock('react-native-reanimated', () => ({
  default: { View: 'AnimatedView' },
  useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
  useAnimatedStyle: (fn: () => unknown) => fn(),
}));
vi.mock('@/analytics', () => ({ analytics: { track: vi.fn(), event: {} } }));
vi.mock('@/components/animated-number/AnimatedNumber', () => ({ AnimatedNumber: 'AnimatedNumber' }));
vi.mock('@/components/coin-icon/RainbowCoinIcon', () => ({ default: 'CoinIcon' }));
vi.mock('@/components/live-token-text/useLiveTokenValue', () => ({
  useLiveTokenSharedValue: ({ tokenId, fallback }: { tokenId?: string; fallback: string }) => ({
    value: tokenId ? state.unitPrice : fallback,
  }),
  useLiveTokenValue: ({ tokenId, fallback }: { tokenId?: string; fallback: string }) => (tokenId ? state.cap : fallback),
}));
vi.mock('@/design-system', () => ({ AnimatedText: 'AnimatedText', Box: 'Box', Text: 'Text', TextShadow: 'TextShadow' }));
vi.mock('@/features/charts/candlestick/utils', () => ({ arePricesEqual: Object.is }));
vi.mock('@/features/charts/stores/chartsStore', () => ({ useChartType: () => state.chartType }));
vi.mock('@/features/charts/stores/derived/useCandlestickPrice', () => ({ useCandlestickPrice: {} }));
vi.mock('@/features/spot-pnl/ui/SpotPnlPill', () => ({ SpotPnlPill: 'SpotPnlPill' }));
vi.mock('@/hooks/useAccountSettings', () => ({ default: () => ({ nativeCurrency: state.currency }) }));
vi.mock('@/state/internal/hooks/useListenerRouteGuard', () => ({ useListenerRouteGuard: vi.fn() }));
vi.mock('@/state/internal/hooks/useStoreSharedValue', () => ({ useStoreSharedValue: () => [{ value: { price: state.candlePrice } }, {}] }));
vi.mock('@/worklets/colors', () => ({ getSolidColorEquivalent: () => '#ffffff' }));
vi.mock('../shared/CollapsibleSection', () => ({ LAYOUT_ANIMATION: {} }));
vi.mock('../shared/Separator', () => ({ SheetSeparator: 'Separator' }));
vi.mock('../../context/ExpandedAssetSheetContext', () => ({
  useExpandedAssetSheetContext: () => ({
    accentColors: {},
    accountAsset: state.owned
      ? {
          uniqueId: `token_${state.chainId}`,
          chainId: state.chainId,
          symbol: 'TOKEN',
          balance: { amount: '2', display: '2 TOKEN' },
          native: { balance: { amount: '1', display: state.balanceDisplay }, price: { amount: state.unitPrice } },
        }
      : undefined,
    basicAsset: { address: 'token', uniqueId: `token_${state.chainId}`, chainId: state.chainId, price: { value: Number(state.unitPrice) } },
    isOwnedAsset: state.owned,
  }),
}));

type Element = { type: unknown; props: { children?: unknown; value?: { value: string }; style?: { display: string } } };
function elements(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as Element;
  return [element, ...elements(element.props.children)];
}
function displayed() {
  const tree = elements(BalanceSection());
  return {
    value: tree.find(el => el.type === 'AnimatedNumber')?.props.value?.value,
    capVisible: tree.find(el => el.type === 'AnimatedView')?.props.style?.display === 'flex',
  };
}
beforeEach(() =>
  Object.assign(state, {
    chainId: SOLANA_CHAIN_ID,
    chartType: ChartType.Line,
    unitPrice: '100',
    candlePrice: '500',
    cap: '',
    balanceDisplay: '$1.00',
    currency: 'USD',
    owned: true,
  })
);

it.each([1, SOLANA_CHAIN_ID])('uses live/candlestick repricing and liquidity capping on chain %s', chainId => {
  state.chainId = chainId;
  expect(displayed()).toEqual({ value: '$200.00', capVisible: false });
  state.unitPrice = '120';
  expect(displayed()).toEqual({ value: '$240.00', capVisible: false });
  state.chartType = ChartType.Candlestick;
  expect(displayed()).toEqual({ value: '$1,000.00', capVisible: false });
  state.cap = '1';
  expect(displayed()).toEqual({ value: '$1.00', capVisible: true });
});

it.each([1, SOLANA_CHAIN_ID])('renders the shared P&L entry point for held and sold-out tokens on chain %s', chainId => {
  state.chainId = chainId;
  expect(elements(BalanceSection()).some(el => el.type === 'SpotPnlPill')).toBe(true);
  state.owned = false;
  expect(elements(BalanceSection()).some(el => el.type === 'SpotPnlPill')).toBe(true);
});

it('inherits EVM currency-switch behavior until a matching live quote arrives', () => {
  expect(displayed()).toEqual({ value: '$200.00', capVisible: false });
  state.currency = 'EUR';
  expect(displayed()).toEqual({ value: '€200.00', capVisible: false });
  state.unitPrice = '90';
  expect(displayed()).toEqual({ value: '€180.00', capVisible: false });
});
