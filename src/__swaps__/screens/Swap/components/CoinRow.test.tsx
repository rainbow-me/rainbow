import { address } from '@solana/addresses';
import { zeroAddress } from 'viem';
import { beforeEach, expect, it, vi } from 'vitest';

import { type SupportedAssetAddress } from '@/__swaps__/types/assets';
import { getBlockExplorer, openAddressInBlockExplorer, openTokenInBlockExplorer } from '@/features/network/utils/blockExplorer';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { setClipboard } from '@/hooks/useClipboard';
import { USDC_ADDRESS } from '@/references/constants';
import { toggleFavorite } from '@/resources/favorites';

import { CoinRow } from './CoinRow';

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
vi.mock('@/resources/favorites', () => ({ toggleFavorite: vi.fn() }));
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
  return column ? column.props.children.props.children.props.children.filter(Boolean) : undefined;
}
function infoMenu(props: {
  address: SupportedAssetAddress;
  chainId: 1 | 8453 | typeof SOLANA_CHAIN_ID;
  isSupportedChain: boolean;
  isVerified: boolean;
}) {
  const [info] = actions({
    asset: { ...asset, address: props.address, chainId: props.chainId, isVerified: props.isVerified },
    isSupportedChain: props.isSupportedChain,
  });
  return info.type(info.props);
}
it.each([asset, solanaAsset])('renders favorite state and forwards the exact $symbol asset', selectedAsset => {
  const [, star] = actions({ asset: selectedAsset, isFavorite: true });
  expect(star.props.color).toBe('#FFCB0F');
  star.props.onPress();
  expect(vi.mocked(toggleFavorite).mock.calls[0][0]).toBe(selectedAsset);
  expect(actions({ asset: selectedAsset, isFavorite: false })[1].props.color).toBeUndefined();
  expect(actions({ asset: selectedAsset, hideFavoriteButton: true })[1]).toBeUndefined();
});
it('omits output actions for input rows', () => {
  expect(actions({ output: false })).toBeUndefined();
});
it('shows the token amount under the name and the cash value in the balance pill', () => {
  const row = CoinRow({ asset, subtitle: '1.5 ETH', balance: '$4,500.00', onPress: vi.fn() });
  const content = row.props.children.props.children[0].props.children.props.children.props.children;
  const [details, pill] = content.props.children;
  const [, text] = details.props.children;
  expect(text.props.children[1].props.children.props.children).toBe('1.5 ETH');
  expect(pill.props.balance).toBe('$4,500.00');
});
it.each([
  { ...asset, isNativeAsset: true },
  { ...asset, address: zeroAddress, uniqueId: `${zeroAddress}_8453`, chainId: 8453 as const, isNativeAsset: true },
  { ...solanaAsset, address: NATIVE_SOL_ADDRESS, uniqueId: `${NATIVE_SOL_ADDRESS}_${SOLANA_CHAIN_ID}`, isNativeAsset: true },
])('disables the token contract action for native asset $uniqueId', nativeAsset => {
  const [info] = actions({ asset: nativeAsset });
  expect(info.props.disabled).toBe(true);
  expect(info.props.onPress).toBeUndefined();
});
it('passes the selected deployment to the caller without canonicalizing the swap asset', () => {
  const onPress = vi.fn();
  const base = {
    ...asset,
    address: zeroAddress,
    uniqueId: `${zeroAddress}_8453`,
    chainId: 8453 as const,
    mainnetAddress: 'eth' as const,
  };
  const row = CoinRow({ asset: base, onPress });
  const stopPropagation = vi.fn();
  row.props.children.props.children[0].props.children.props.onPress({ stopPropagation });
  expect(stopPropagation).toHaveBeenCalledOnce();
  expect(onPress).toHaveBeenCalledWith(base);
});

it('uses the shared copy and explorer menu for a Solana token without changing mint case', () => {
  const address = solanaMint;
  const menu = infoMenu({ address, chainId: SOLANA_CHAIN_ID, isSupportedChain: true, isVerified: true });
  expect(menu.props.menuConfig.menuItems[1].actionTitle).toBe('Solscan');
  expect(getBlockExplorer).toHaveBeenCalledWith({ chainId: SOLANA_CHAIN_ID });
  menu.props.onPressMenuItem({ nativeEvent: { actionKey: 'copyAddress' } });
  expect(setClipboard).toHaveBeenCalledWith(address);
  menu.props.onPressMenuItem({ nativeEvent: { actionKey: 'blockExplorer' } });
  expect(openTokenInBlockExplorer).toHaveBeenCalledWith({ address, chainId: SOLANA_CHAIN_ID });
});

it('opens the EVM token page and retains unsupported-chain menu behavior', () => {
  const props = { address: USDC_ADDRESS, chainId: 1, isSupportedChain: true, isVerified: false } as const;
  infoMenu(props).props.onPressMenuItem({ nativeEvent: { actionKey: 'blockExplorer' } });
  expect(openTokenInBlockExplorer).toHaveBeenCalledWith({ address: props.address, chainId: props.chainId });
  expect(openAddressInBlockExplorer).not.toHaveBeenCalled();
  expect(infoMenu({ ...props, isSupportedChain: false }).props.menuConfig.menuItems).toHaveLength(1);
});
