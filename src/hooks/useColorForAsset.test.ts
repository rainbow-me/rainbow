import { address as solanaAddress } from '@solana/addresses';
import { beforeEach, expect, it, vi } from 'vitest';

import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { queryClient } from '@/react-query';
import { externalTokenQueryKey } from '@/resources/assets/externalAssetsQuery';
import ethereumUtils, { getAddressAndChainIdFromUniqueId } from '@/utils/ethereumUtils';

import useColorForAsset from './useColorForAsset';

const mocks = vi.hoisted(() => ({
  currency: 'USD',
  accountAsset: vi.fn(),
  imageColor: vi.fn(),
  colors: {
    isColorDark: () => false,
    brighten: (color: string) => color,
    blueGreyDark: '#999999',
    avatarBackgrounds: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777'],
  },
}));
vi.mock('react', async () => ({ ...(await vi.importActual('react')), useMemo: (fn: () => unknown) => fn() }));
vi.mock('@/theme/ThemeContext', () => ({ useTheme: () => ({ isDarkMode: true, colors: mocks.colors }) }));
vi.mock('../styles/colors', () => ({ lightModeThemeColors: {} }));
vi.mock('./usePersistentDominantColorFromImage', () => ({ usePersistentDominantColorFromImage: mocks.imageColor }));
vi.mock('@/state/assets/userAssets', () => ({
  userAssetsActions: { getLegacyUserAsset: mocks.accountAsset },
  userAssetsStore: { getState: () => ({ getLegacyUserAsset: mocks.accountAsset }) },
}));
vi.mock('@/state/assets/userAssetsStoreManager', () => ({ userAssetsStoreManager: { getState: () => ({ currency: mocks.currency }) } }));
vi.mock('@/state/wallets/walletsStore', () => ({ getAccountAddress: vi.fn() }));
vi.mock('@/handlers/assets', () => ({ isNativeAsset: vi.fn(), getOnchainAssetBalance: vi.fn() }));
vi.mock('@/handlers/web3', () => ({ getProvider: vi.fn(), isTestnetChain: vi.fn(), toHex: vi.fn() }));
vi.mock('@/utils/openInBrowser', () => ({ openInBrowser: vi.fn() }));
vi.mock('@/features/network/utils/blockExplorer', () => ({
  getBlockExplorer: vi.fn(),
  openAddressInBlockExplorer: vi.fn(),
  openTokenInBlockExplorer: vi.fn(),
}));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: { getState: () => ({ getChainsIdByName: () => ({ mainnet: 1, solana: SOLANA_CHAIN_ID }) }) },
}));
vi.mock('@/graphql', () => ({ metadataClient: {} }));

const SOLANA_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const EVM_ADDRESS = '0xAbCd000000000000000000000000000000000000';

beforeEach(() => {
  queryClient.clear();
  mocks.currency = 'USD';
  mocks.accountAsset.mockReset();
  mocks.imageColor.mockReset();
});

it('reads Solana metadata with the original mint casing and current currency', () => {
  queryClient.setQueryData(externalTokenQueryKey({ address: SOLANA_MINT, chainId: SOLANA_CHAIN_ID, currency: 'USD' }), {
    colors: { primary: '#123456' },
    icon_url: 'https://example.com/sol.png',
  });
  const asset = { uniqueId: `${SOLANA_MINT}_${SOLANA_CHAIN_ID}`, chainId: SOLANA_CHAIN_ID };
  expect(useColorForAsset(asset)).toBe('#123456');
  expect(useColorForAsset({ address: solanaAddress(SOLANA_MINT), chainId: SOLANA_CHAIN_ID })).toBe('#123456');
  expect(mocks.imageColor).toHaveBeenCalledWith('https://example.com/sol.png');
  expect(mocks.accountAsset).not.toHaveBeenCalled();
  expect(ethereumUtils.getAssetFromAllAssets(`${SOLANA_MINT.toLowerCase()}_${SOLANA_CHAIN_ID}`)).toBeUndefined();
  mocks.currency = 'EUR';
  expect(ethereumUtils.getAssetFromAllAssets(asset.uniqueId)).toBeUndefined();
});

it('preserves EVM normalization and owned-asset precedence over external metadata', () => {
  queryClient.setQueryData(externalTokenQueryKey({ address: EVM_ADDRESS.toLowerCase(), chainId: 1, currency: 'USD' }), {
    colors: { primary: '#123456' },
  });
  const uniqueId = `${EVM_ADDRESS}_1`;
  expect(useColorForAsset({ uniqueId })).toBe('#123456');
  expect(mocks.accountAsset).toHaveBeenCalledWith(uniqueId.toLowerCase());
  mocks.accountAsset.mockReturnValue({ colors: { primary: '#abcdef' } });
  expect(useColorForAsset({ uniqueId })).toBe('#abcdef');
  expect(useColorForAsset({ uniqueId, colors: { primary: '#fedcba' } })).toBe('#fedcba');
});

it('uses the expanded sheet image URL when metadata is not cached', () => {
  mocks.imageColor.mockReturnValue('#abcdef');
  expect(
    useColorForAsset({ uniqueId: `${SOLANA_MINT}_${SOLANA_CHAIN_ID}`, chainId: SOLANA_CHAIN_ID, iconUrl: 'https://example.com/spl.png' })
  ).toBe('#abcdef');
  expect(mocks.imageColor).toHaveBeenCalledWith('https://example.com/spl.png');
});

it('supports shared and legacy ID formats without changing address casing', () => {
  expect(getAddressAndChainIdFromUniqueId(`${SOLANA_MINT}_solana`)).toEqual({ address: SOLANA_MINT, chainId: SOLANA_CHAIN_ID });
  expect(getAddressAndChainIdFromUniqueId(`${EVM_ADDRESS}_mainnet`)).toEqual({ address: EVM_ADDRESS, chainId: 1 });
  expect(getAddressAndChainIdFromUniqueId('eth')).toEqual({ address: 'eth', chainId: 1 });
});
