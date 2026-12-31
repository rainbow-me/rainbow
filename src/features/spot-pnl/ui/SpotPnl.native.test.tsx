import React, { act } from 'react';

import { type ReactNativeType } from 'react-native/types_generated/Libraries/Renderer/shims/ReactNativeTypes.d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';

import { type WalletTokenTrades } from '../core/spotPnl';
import { SpotPnlPill } from './SpotPnlPill';
import { SpotPnlSheet } from './SpotPnlSheet';

const state = vi.hoisted(() => ({
  wallet: 'SolanaOwner',
  evmWallet: '0xAbCd',
  chainId: 1399811149,
  mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  routeWallet: undefined as string | undefined,
  trades: null as WalletTokenTrades | null,
  settled: true,
  balance: '10',
  texts: [] as string[],
  press: undefined as (() => void) | undefined,
  profile: vi.fn(),
  asset: vi.fn(),
  ens: vi.fn(),
}));
vi.mock('@/analytics', () => ({ analytics: { track: vi.fn(), event: {} } }));
vi.mock('@/components/animations/animationConfigs', () => ({ SPRING_CONFIGS: { sheetTransition: {} } }));
vi.mock('react-native-reanimated', () => {
  const transition = { springify: () => transition, mass: () => transition, damping: () => transition, stiffness: () => transition };
  return { default: { View: () => null }, FadeIn: { duration: () => ({}) }, LinearTransition: transition };
});
vi.mock('@/components/animations/ButtonPressAnimation', () => ({
  ButtonPressAnimation: ({ children, onPress }: React.PropsWithChildren<{ onPress: () => void }>) => {
    state.press = onPress;
    return children;
  },
}));
vi.mock('@/components/coin-icon/RainbowCoinIcon', () => ({ default: () => null }));
vi.mock('@/components/PanelSheet/PanelSheet', () => ({ PanelSheet: ({ children }: React.PropsWithChildren) => children }));
vi.mock('@/design-system', () => {
  const Container = ({ children }: React.PropsWithChildren) => children;
  return {
    Box: Container,
    TextShadow: Container,
    Separator: () => null,
    Text: ({ children }: React.PropsWithChildren) => {
      if (typeof children === 'string') state.texts.push(children);
      return null;
    },
  };
});
vi.mock('@/components/live-token-text/useLiveTokenValue', () => ({ useLiveTokenValue: () => '20' }));
vi.mock('@/features/currency/stores/currencyConversionStore', () => ({
  useCurrencyConversionStore: (select: (value: unknown) => unknown) =>
    select({ getData: () => ({ usdToNativeCurrencyConversionRate: 1 }) }),
}));
vi.mock('@/features/ens/data/stores/imageStore', () => ({
  useEnsImageStore: (select: (value: unknown) => unknown) => select({ get: state.ens }),
}));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: { getState: () => ({ getChainsLabel: () => ({}) }) },
}));
vi.mock('@/features/solana/data/solanaBalancesStore', () => ({ useSolanaBalancesAddress: () => state.wallet }));
vi.mock('@/hooks/useWalletAsset', () => ({
  useWalletAsset: (id: string) => {
    state.asset(id);
    return { balance: { amount: state.balance }, decimals: 5, symbol: 'BONK', name: 'Bonk', native: { price: { amount: '20' } } };
  },
}));
vi.mock('@/navigation/Navigation', () => ({ default: { handleAction: vi.fn() } }));
vi.mock('@/navigation/RouteContext', () => ({
  useRoute: () => ({
    params: {
      address: state.mint,
      chainId: state.chainId,
      walletAddress: state.routeWallet,
      entryPoint: 'pill',
      trades: state.trades,
      ensName: 'stale.eth',
    },
  }),
}));
vi.mock('@/resources/assets/externalAssetsQuery', () => ({ useExternalToken: () => ({ data: undefined }) }));
vi.mock('@/screens/change-wallet/components/AddressAvatar', () => ({ AddressAvatar: () => null }));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({
  userAssetsStoreManager: (select: (value: unknown) => unknown) => select({ currency: 'USD' }),
}));
vi.mock('@/state/wallets/walletsStore', () => ({
  useWalletsStore: (select: (value: unknown) => unknown) => select({ accountAddress: state.evmWallet }),
  useAccountProfileInfo: (address?: string) => {
    state.profile(address);
    return { accountColor: 1, accountENS: 'paired.eth', accountName: 'Wallet' };
  },
}));
vi.mock('@/theme/ThemeContext', () => ({ useTheme: () => ({ colors: { green: '#00ff00', red: '#ff0000' } }) }));
vi.mock('@/utils/profileUtils', () => ({ addressHashedColorIndex: () => 1 }));
vi.mock('../data/tokenTradesStore', () => ({
  useSpotPnlTokenId: (select?: (value: string) => unknown) => {
    const id = `${state.mint}:${state.chainId}`;
    return select ? select(id) : id;
  },
  useViewedTokenWalletAddress: () => state.wallet,
  useTokenTradesStore: (select: (value: unknown) => unknown) => select({ getData: () => state.trades, getStatus: () => state.settled }),
  createTokenTradesStore: vi.fn(() => {
    throw new Error('Unexpected separate trades query');
  }),
}));
vi.mock('./useCirculatingSupply', () => ({ useCirculatingSupply: () => null }));

const renderer = await vi.importActual<ReactNativeType>('react-native/Libraries/Renderer/implementations/ReactNativeRenderer-dev');
function renderPill() {
  state.texts = [];
  state.press = undefined;
  act(() =>
    renderer.render(
      <SpotPnlPill
        token={{
          address: state.mint,
          chainId: state.chainId,
          uniqueId: `${state.mint}_${state.chainId}`,
          balance: state.balance,
          initialPrice: '20',
          initialPriceUpdatedAt: 0,
        }}
        surfaceColor="#000000"
        onShown={() => undefined}
      />,
      149,
      undefined,
      undefined
    )
  );
}
function renderSheet() {
  act(() => renderer.render(<SpotPnlSheet />, 149, undefined, undefined));
}
beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(state, {
    wallet: 'SolanaOwner',
    chainId: SOLANA_CHAIN_ID,
    routeWallet: undefined,
    settled: true,
    balance: '10',
    texts: [],
    press: undefined,
    trades: {
      purchasedTokenBalance: '10',
      tokenAcquisitionCostUsd: '100',
      tokenAmountSold1y: '0',
      amountSoldUsd1y: '0',
      realizedProfitUsd1y: '0',
      lastTransactionAt: 1,
      tokenBalanceLive: '2',
    },
  });
});
afterEach(() => act(() => renderer.unmountComponentAtNode(149)));

it('opens Solana P&L from the pill without changing the mint or network', () => {
  renderPill();
  expect(state.texts).toContain('$100');
  expect(state.press).toBeDefined();
  act(() => state.press?.());
  expect(Navigation.handleAction).toHaveBeenCalledWith(Routes.SPOT_PNL_SHEET, {
    address: state.mint,
    chainId: SOLANA_CHAIN_ID,
    entryPoint: 'pill',
  });
});

it('retains the current cost basis during refresh but never carries it into another Solana account', () => {
  renderPill();
  state.trades = null;
  state.settled = false;
  renderPill();
  expect(state.texts).toContain('$100');
  state.wallet = 'solanaOwner';
  renderPill();
  expect(state.texts).toEqual([]);
});

it('uses the selected Solana holding in the detail sheet without treating its address as ENS', () => {
  renderSheet();
  expect(state.texts).toContain('$200');
  expect(state.asset).toHaveBeenCalledWith(`${state.mint}_${SOLANA_CHAIN_ID}`);
  expect(state.profile).toHaveBeenCalledWith(undefined);
  expect(state.ens).toHaveBeenCalledWith(undefined);
  expect(state.texts).not.toContain('paired.eth');
});

it('treats case-different Solana addresses as other holders and uses their indexed holding', () => {
  state.routeWallet = 'solanaOwner';
  renderSheet();
  expect(state.texts).toContain('$40');
  expect(state.texts).not.toContain('$200');
  expect(state.ens).toHaveBeenCalledWith(undefined);
});

it('preserves case-insensitive selected-wallet matching for EVM', () => {
  state.chainId = 1;
  state.routeWallet = '0xabcd';
  renderSheet();
  expect(state.texts).toContain('$200');
  expect(state.profile).toHaveBeenCalledWith('0xabcd');
});
