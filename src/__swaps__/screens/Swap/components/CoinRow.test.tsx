import { address } from '@solana/addresses';
import { beforeEach, expect, it, vi } from 'vitest';

import { getBlockExplorer, openAddressInBlockExplorer, openTokenInBlockExplorer } from '@/features/network/utils/blockExplorer';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { setClipboard } from '@/hooks/useClipboard';
import { toggleFavorite, useIsFavorite } from '@/resources/favorites';

import { CoinRow } from './CoinRow';

const state = vi.hoisted(() => ({ favorite: false }));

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
vi.mock('@/resources/favorites', () => ({ useIsFavorite: vi.fn(() => state.favorite), toggleFavorite: vi.fn() }));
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

beforeEach(() => {
  vi.clearAllMocks();
  state.favorite = false;
});

const asset = { uniqueId: 'eth_1', address: 'eth' as const, chainId: 1 as const, name: 'Ethereum', symbol: 'ETH', decimals: 18 };
const solanaMint = address('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
const solanaAsset = {
  uniqueId: `${solanaMint}_${SOLANA_CHAIN_ID}`,
  address: solanaMint,
  chainId: SOLANA_CHAIN_ID,
  name: 'Bonk',
  symbol: 'BONK',
  decimals: 5,
};
function actions(props: Partial<Parameters<typeof CoinRow>[0]> = {}) {
  const row = CoinRow({ asset, output: true, onPress: vi.fn(), ...props });
  const column = row.props.children.props.children[1];
  return column ? column.props.children.props.children.props.children : undefined;
}
function infoMenu(props: {
  address: string;
  chainId: 1 | 8453 | typeof SOLANA_CHAIN_ID;
  isSupportedChain: boolean;
  isVerified: boolean;
  explorerType?: 'address' | 'token';
}) {
  const [info] = actions({
    asset: { ...asset, address: props.address as 'eth', chainId: props.chainId, isVerified: props.isVerified },
    isSupportedChain: props.isSupportedChain,
    explorerType: props.explorerType,
  });
  return info.type(info.props);
}
it.each([asset, solanaAsset])('renders favorite state and forwards the exact $symbol asset', selectedAsset => {
  state.favorite = true;
  const [, star] = actions({ asset: selectedAsset });
  expect(vi.mocked(useIsFavorite).mock.calls[0][0]).toBe(selectedAsset);
  expect(star.props.color).toBe('#FFCB0F');
  star.props.onPress();
  expect(vi.mocked(toggleFavorite).mock.calls[0][0]).toBe(selectedAsset);
  state.favorite = false;
  expect(actions({ asset: selectedAsset })[1].props.color).toBeUndefined();
  expect(actions({ asset: selectedAsset, hideFavoriteButton: true })[1]).toBe(false);
});
it('omits output actions for input rows and disables a native token contract action', () => {
  expect(actions({ output: false })).toBeUndefined();
  expect(actions({ asset: { ...asset, isNativeAsset: true }, explorerType: 'token' })[0].props.disabled).toBe(true);
});
it('passes the selected deployment to the caller without canonicalizing the swap asset', () => {
  const onPress = vi.fn();
  const base = { ...asset, uniqueId: 'eth_8453', chainId: 8453 as const, mainnetAddress: 'eth' as const };
  const row = CoinRow({ asset: base, onPress });
  const stopPropagation = vi.fn();
  row.props.children.props.children[0].props.children.props.onPress({ stopPropagation });
  expect(stopPropagation).toHaveBeenCalledOnce();
  expect(onPress).toHaveBeenCalledWith(base);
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
