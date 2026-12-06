import { beforeEach, expect, it, vi } from 'vitest';

import { TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { SolanaSwapTokenRow } from './SolanaSwapTokenRow';

const mocks = vi.hoisted(() => ({ favorite: false, toggle: vi.fn() }));
vi.mock('@/__swaps__/screens/Swap/components/CoinRow', () => ({ CoinRowView: 'CoinRowView', CoinRowInfoButton: 'InfoButton' }));
vi.mock('@/__swaps__/screens/Swap/components/CoinRowButton', () => ({ CoinRowButton: 'CoinRowButton' }));
vi.mock('@/resources/favorites', () => ({
  useIsFavorite: () => mocks.favorite,
  toggleFavorite: mocks.toggle,
  determineFavoriteAddressAndChain: (address: string, mainnetAddress: string | undefined, chainId: number) => ({
    addressToFetch: mainnetAddress ?? address,
    chainToFetchOn: mainnetAddress ? 1 : chainId,
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.favorite = false;
});

it('uses the shared row and token explorer action with the exact Solana mint and chain ID', () => {
  const onPress = vi.fn();
  const token = TEST_SWAP_ASSETS.bonk;
  const row = SolanaSwapTokenRow({ token, output: true, onPress });
  expect(row.type).toBe('CoinRowView');
  expect(row.props).toMatchObject({ name: 'Bonk', subtitle: 'BONK · Solana', output: true, onPress });
  const [info, star] = row.props.actions.props.children;
  expect(info.props).toMatchObject({ address: token.asset.address, chainId: SOLANA_CHAIN_ID, explorerType: 'token' });
  star.props.onPress();
  expect(mocks.toggle).toHaveBeenCalledWith(
    expect.objectContaining({ address: token.asset.address, chainId: SOLANA_CHAIN_ID, isNativeAsset: false })
  );
  mocks.favorite = true;
  const selected = SolanaSwapTokenRow({ token, output: true, onPress });
  expect(selected.props.actions.props.children[1].props.color).toBe('#FFCB0F');
});

it('favorites native SOL using its backend identity without offering a fabricated token mint', () => {
  const row = SolanaSwapTokenRow({ token: TEST_SWAP_ASSETS.sol, output: true, onPress: vi.fn() });
  const [info, star] = row.props.actions.props.children;
  expect(info.props.disabled).toBe(true);
  star.props.onPress();
  expect(mocks.toggle).toHaveBeenCalledWith(
    expect.objectContaining({ address: 'So11111111111111111111111111111111111111111', chainId: SOLANA_CHAIN_ID, isNativeAsset: true })
  );
});

it('uses the input row without output actions', () => {
  const row = SolanaSwapTokenRow({ token: TEST_SWAP_ASSETS.usdc, balance: '12', output: false, onPress: vi.fn() });
  expect(row.props.subtitle).toBe('12 USDC · Solana');
  expect(row.props.actions).toBeUndefined();
});

it('keeps the EVM explorer on the selected deployment and favorites on its mainnet identity', () => {
  const mainnetAddress = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as const;
  const token = { ...TEST_SWAP_ASSETS['base-usdc'], mainnetAddress };
  const row = SolanaSwapTokenRow({ token, output: true, onPress: vi.fn() });
  const [info, star] = row.props.actions.props.children;
  expect(info.props).toMatchObject({ address: token.asset.address, chainId: 8453, explorerType: 'token' });
  star.props.onPress();
  expect(mocks.toggle).toHaveBeenCalledWith(mainnetAddress, 1);
});

it.each(['sol', 'base-eth'] as const)('passes %s metadata to the shared coin icon', id => {
  const token = { ...TEST_SWAP_ASSETS[id], iconUrl: 'https://example.com/token.png' };
  const row = SolanaSwapTokenRow({ token, output: true, onPress: vi.fn() });
  expect(row.props).toMatchObject({
    iconUrl: token.iconUrl,
    symbol: token.symbol,
    chainId: token.chain === 'evm' ? token.asset.chainId : SOLANA_CHAIN_ID,
  });
  expect(row.props).not.toHaveProperty('icon');
});
