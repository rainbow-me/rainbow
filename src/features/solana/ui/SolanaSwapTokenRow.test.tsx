import { beforeEach, expect, it, vi } from 'vitest';

import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import ethereumUtils from '@/utils/ethereumUtils';

import { SolanaSwapTokenRow } from './SolanaSwapTokenRow';

const mocks = vi.hoisted(() => ({ copy: vi.fn(), open: vi.fn(), haptics: vi.fn() }));
vi.mock('react-native-turbo-haptics', () => ({ triggerHaptics: mocks.haptics }));
vi.mock('@/__swaps__/screens/Swap/components/CoinRow', () => ({ CoinRowView: 'CoinRowView' }));
vi.mock('@/__swaps__/screens/Swap/components/CoinRowButton', () => ({ CoinRowButton: 'CoinRowButton' }));
vi.mock('@/components/native-context-menu/contextMenu', () => ({ default: 'ContextMenu' }));
vi.mock('@/hooks/useClipboard', () => ({ setClipboard: mocks.copy }));
vi.mock('@/utils/openInBrowser', () => ({ openInBrowser: mocks.open }));
vi.mock('@/languages', () => ({
  t: (key: string) => key,
  l: {
    token_search: { section_header: { verified: 'Verified', unverified: 'Unverified' } },
    exchange: { coin_row: { token: 'Token', copy_contract_address: 'Copy contract address', view_on: 'View on' } },
  },
}));

beforeEach(() => vi.clearAllMocks());

it('uses the shared output row and preserves mint case for copy and explorer actions', () => {
  const onPress = vi.fn();
  const row = SolanaSwapTokenRow({ token: TEST_SWAP_ASSETS['bonk'], output: true, onPress });
  expect(row.type).toBe('CoinRowView');
  expect(row.props).toMatchObject({ name: 'Bonk', subtitle: 'BONK · Solana', output: true, onPress });
  const [info, star] = row.props.actions.props.children;
  expect(info.props.menuConfig.menuTitle).toBe('Unverified Token');
  const select = (actionKey: string) => info.props.onPressMenuItem({ nativeEvent: { actionKey } });
  select('copyAddress');
  expect(mocks.copy).toHaveBeenCalledWith(TEST_SWAP_ASSETS.bonk.asset.address);
  select('blockExplorer');
  expect(mocks.open).toHaveBeenCalledWith(`https://solscan.io/token/${TEST_SWAP_ASSETS.bonk.asset.address}`);
  expect(star.props.disabled).toBe(true);
});

it('does not offer a fabricated token mint for native SOL', () => {
  const row = SolanaSwapTokenRow({ token: TEST_SWAP_ASSETS['sol'], output: true, onPress: vi.fn() });
  const [info] = row.props.actions.props.children;
  expect(info.props.disabled).toBe(true);
  expect(info.props.onPress).toBeUndefined();
});

it('uses the input row without output actions', () => {
  const row = SolanaSwapTokenRow({ token: TEST_SWAP_ASSETS['usdc'], balance: '12', output: false, onPress: vi.fn() });
  expect(row.props.subtitle).toBe('12 USDC · Solana');
  expect(row.props.actions).toBeUndefined();
});

vi.mock('@/utils/ethereumUtils', () => ({ default: { getBlockExplorer: () => 'Basescan', openTokenEtherscanURL: vi.fn() } }));

it('opens the selected ERC-20 contract on its EVM chain explorer', () => {
  const token = TEST_SWAP_ASSETS['base-usdc'];
  const row = SolanaSwapTokenRow({ token, output: true, onPress: vi.fn() });
  const [info] = row.props.actions.props.children;
  info.props.onPressMenuItem({ nativeEvent: { actionKey: 'blockExplorer' } });
  expect(ethereumUtils.openTokenEtherscanURL).toHaveBeenCalledWith({ address: token.asset.address, chainId: 8453 });
});

it.each(['sol', 'base-eth'] as const)('passes %s metadata to the shared coin icon without a custom image', id => {
  const token = { ...TEST_SWAP_ASSETS[id], iconUrl: 'https://example.com/token.png' };
  const row = SolanaSwapTokenRow({ token, output: true, onPress: vi.fn() });
  expect(row.props).toMatchObject({
    iconUrl: token.iconUrl,
    symbol: token.symbol,
    chainId: token.chain === 'evm' ? token.asset.chainId : 1399811149,
  });
  expect(row.props).not.toHaveProperty('icon');
});
