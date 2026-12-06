import { beforeEach, expect, it, vi } from 'vitest';

import { getBlockExplorer, openAddressInBlockExplorer, openTokenInBlockExplorer } from '@/features/network/utils/blockExplorer';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { setClipboard } from '@/hooks/useClipboard';

import { CoinRowView } from './CoinRow';

vi.mock('react', async original => ({
  ...(await original<typeof import('react')>()),
  useCallback: (fn: unknown) => fn,
  useMemo: (fn: () => unknown) => fn(),
}));
vi.mock('react-native-turbo-haptics', () => ({ triggerHaptics: vi.fn() }));
vi.mock('@/components/animations/ButtonPressAnimation', () => ({ ButtonPressAnimation: 'Button' }));
vi.mock('@/components/coin-icon/RainbowCoinIcon', () => ({ default: 'Icon' }));
vi.mock('@/components/native-context-menu/contextMenu', () => ({ default: 'ContextMenu' }));
vi.mock('@/design-system', () => ({
  Box: 'Box',
  Column: 'Column',
  Columns: 'Columns',
  HitSlop: 'HitSlop',
  Inline: 'Inline',
  Text: 'Text',
}));
vi.mock('./BalancePill', () => ({ BalancePill: 'BalancePill' }));
vi.mock('./CoinRowButton', () => ({ CoinRowButton: 'CoinRowButton' }));
vi.mock('@/resources/favorites', () => ({ determineFavoriteAddressAndChain: vi.fn(), toggleFavorite: vi.fn() }));
vi.mock('@/state/assets/userAssets', () => ({ useUserAssetsStore: vi.fn() }));
vi.mock('@/hooks/useClipboard', () => ({ setClipboard: vi.fn() }));
vi.mock('@/features/network/utils/blockExplorer', () => ({
  getBlockExplorer: vi.fn(() => 'Solscan'),
  openAddressInBlockExplorer: vi.fn(),
  openTokenInBlockExplorer: vi.fn(),
}));
vi.mock('@/languages', () => ({
  t: (key: string, params?: { blockExplorerName?: string }) => params?.blockExplorerName ?? key,
  l: {
    token_search: { section_header: { verified: 'Verified', unverified: 'Unverified' } },
    exchange: { coin_row: { copy_contract_address: 'Copy', view_on: 'View', token: 'Token' } },
  },
}));

beforeEach(() => vi.clearAllMocks());

function actions(props: Partial<Parameters<typeof CoinRowView>[0]> = {}) {
  const row = CoinRowView({ output: true, chainId: 1, symbol: 'TOKEN', onPress: vi.fn(), ...props });
  const column = row.props.children.props.children[1];
  return column ? column.props.children.props.children.props.children : undefined;
}

function infoMenu(props: Partial<Parameters<typeof CoinRowView>[0]>) {
  const [info] = actions(props);
  return info.type(info.props);
}

it('renders shared favorite state and dispatches the supplied callback', () => {
  const onToggleFavorite = vi.fn();
  const [, star] = actions({ isFavorite: true, onToggleFavorite });
  expect(star.props.color).toBe('#FFCB0F');
  star.props.onPress();
  expect(onToggleFavorite).toHaveBeenCalledOnce();
  expect(actions({ isFavorite: false })[1].props.color).toBeUndefined();
  expect(actions({ hideFavoriteButton: true })[1]).toBe(false);
});

it('omits output actions for input rows and disables info without a token address', () => {
  expect(actions({ output: false })).toBeUndefined();
  expect(actions()[0].props.disabled).toBe(true);
});

it('uses the shared copy and explorer menu for a Solana token without changing mint case', () => {
  const address = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
  const menu = infoMenu({ address, chainId: SOLANA_CHAIN_ID, isSupportedChain: true, isVerified: true, explorerType: 'token' });
  expect(menu.props.menuConfig.menuItems[1].actionTitle).toBe('Solscan');
  expect(getBlockExplorer).toHaveBeenCalledWith({ chainId: SOLANA_CHAIN_ID });
  menu.props.onPressMenuItem({ nativeEvent: { actionKey: 'copyAddress' } });
  expect(setClipboard).toHaveBeenCalledWith(address);
  menu.props.onPressMenuItem({ nativeEvent: { actionKey: 'blockExplorer' } });
  expect(openTokenInBlockExplorer).toHaveBeenCalledWith({ address, chainId: SOLANA_CHAIN_ID });
});

it('retains the existing EVM address action and unsupported-chain menu behavior', () => {
  const props = { address: '0xAbC', chainId: 8453, isSupportedChain: true, isVerified: false } as const;
  infoMenu(props).props.onPressMenuItem({ nativeEvent: { actionKey: 'blockExplorer' } });
  expect(openAddressInBlockExplorer).toHaveBeenCalledWith({ address: props.address, chainId: props.chainId });
  expect(infoMenu({ ...props, isSupportedChain: false }).props.menuConfig.menuItems).toHaveLength(1);
});
