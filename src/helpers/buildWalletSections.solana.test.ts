import { describe, expect, it, vi } from 'vitest';

import { type ParsedSearchAsset, type SolanaAssetId } from '@/__swaps__/types/assets';
import { CellType, type CellTypes } from '@/components/asset-list/RecyclerAssetList2/core/ViewTypes';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';

import { buildBriefWalletSectionsSelector, type WalletSectionsState } from './buildWalletSections';

vi.mock('@/handlers/web3', () => ({ assetIsUniqueAsset: () => false }));
vi.mock('@/resources/nfts/utils', () => ({ parseUniqueId: () => ({}) }));
vi.mock('./assets', async importOriginal => ({
  ...(await importOriginal<typeof import('./assets')>()),
  buildBriefUniqueTokenList: () => [],
}));
const solId = `${NATIVE_SOL_ADDRESS}_1399811149` as SolanaAssetId;
const bonkId = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263_1399811149' as SolanaAssetId;
const unknownId = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v_1399811149' as SolanaAssetId;
const sol = { uniqueId: solId, native: { balance: { amount: '20', display: '' } } };
const state = {
  sortedAssets: new Map(),
  hiddenAssets: new Set(),
  isCoinListEdited: false,
  isLoadingUserAssets: false,
  isLoadingEvmAssets: false,
  isLoadingBalance: false,
  nativeCurrency: 'USD',
  pinnedCoins: {},
  collections: new Map(),
  perpsData: { enabled: false },
  polymarketData: { enabled: false },
  rnbwRewardsEnabled: false,
} as unknown as WalletSectionsState;
const evm = (uniqueId: string, amount: string) => ({ uniqueId, balance: { amount }, native: { balance: { amount } } }) as ParsedSearchAsset;
const assetMap = (assets: ParsedSearchAsset[]) => new Map(assets.map(asset => [asset.uniqueId, asset]));
const sections = (overrides: Partial<WalletSectionsState>) =>
  buildBriefWalletSectionsSelector({ ...state, ...overrides }).briefSectionsData;
const coinIds = (rows: CellTypes[]) => rows.flatMap(row => ('uniqueId' in row && row.type === CellType.COIN ? [row.uniqueId] : []));
const split = (rows: CellTypes[]) => {
  const dividerIndex = rows.findIndex(row => row.type === CellType.COIN_DIVIDER);
  return { above: coinIds(rows.slice(0, dividerIndex)), below: coinIds(rows.slice(dividerIndex + 1)), divider: rows[dividerIndex] };
};

describe('Solana wallet list composition', () => {
  it('shows SOL-only holdings and the total instead of the empty-wallet cards', () => {
    const result = buildBriefWalletSectionsSelector({ ...state, solanaBalances: [sol] });
    expect(result.isEmpty).toBe(false);
    expect(coinIds(result.briefSectionsData)).toEqual([solId]);
    expect(result.briefSectionsData.some(row => row.type === CellType.PROFILE_BALANCE_ROW)).toBe(true);
    expect(result.briefSectionsData.some(row => row.type === CellType.RECEIVE_CARD)).toBe(false);
  });
  it('sorts both networks together and applies the five-row limit and divider total', () => {
    const rows = sections({
      sortedAssets: assetMap([evm('eth', '100'), evm('base', '80'), evm('op', '60'), evm('arb', '40'), evm('usdc', '10')]),
      solanaBalances: [sol, { uniqueId: bonkId, native: { balance: { amount: '0.5', display: '' } } }],
    });
    expect(split(rows)).toMatchObject({ above: ['eth', 'base', 'op', 'arb', solId], below: ['usdc', bonkId], divider: { value: '10.5' } });
    const lowerSol = sections({
      sortedAssets: assetMap([evm('eth', '100'), evm('base', '80'), evm('op', '60'), evm('arb', '40'), evm('usdc', '10')]),
      solanaBalances: [{ ...sol, native: { balance: { amount: '5', display: '' } } }],
    });
    expect(split(lowerSol)).toMatchObject({ above: ['eth', 'base', 'op', 'arb', 'usdc'], below: [solId], divider: { value: '5' } });
  });
  it('moves Solana below the divider when its value drops to the threshold', () => {
    const input = { sortedAssets: assetMap([evm('eth', '100')]), solanaBalances: [sol] };
    expect(split(sections(input)).above).toEqual(['eth', solId]);
    expect(split(sections({ ...input, solanaBalances: [{ ...sol, native: { balance: { amount: '1', display: '' } } }] }))).toMatchObject({
      above: ['eth'],
      below: [solId],
    });
  });
  it('uses the selected currency threshold and treats missing prices as zero', () => {
    const rows = sections({
      nativeCurrency: 'JPY',
      sortedAssets: assetMap([evm('eth', '1000')]),
      solanaBalances: [sol, { uniqueId: unknownId, native: { balance: { amount: undefined, display: '' } } }],
    });
    expect(split(rows)).toMatchObject({ above: ['eth'], below: [solId, unknownId], divider: { value: '20' } });
  });
  it('shows five small holdings when there are no standard holdings', () => {
    const rows = sections({
      solanaBalances: Array.from({ length: 6 }, (_, i) => ({
        uniqueId: `sol-${i}` as SolanaAssetId,
        native: { balance: { amount: `0.${6 - i}`, display: '' } },
      })),
    });
    expect(split(rows)).toMatchObject({ above: ['sol-0', 'sol-1', 'sol-2', 'sol-3', 'sol-4'], below: ['sol-5'] });
  });
  it('preserves pinned EVM priority and excludes hidden EVM holdings', () => {
    const rows = sections({
      sortedAssets: assetMap([evm('hidden', '100'), evm('pinned', '0.1')]),
      pinnedCoins: { pinned: true },
      hiddenAssets: new Set(['hidden']) as WalletSectionsState['hiddenAssets'],
      solanaBalances: [sol],
    });
    expect(split(rows).above).toEqual(['pinned', solId]);
    expect(coinIds(rows)).not.toContain('hidden');
  });
  it('preserves the legacy list with no Solana holdings and includes Solana during editing', () => {
    const input = { ...state, sortedAssets: assetMap([evm('eth', '100')]) };
    expect(buildBriefWalletSectionsSelector({ ...input, solanaBalances: [] })).toEqual(buildBriefWalletSectionsSelector(input));
    const rows = sections({ ...input, isCoinListEdited: true, solanaBalances: [sol] });
    expect(coinIds(rows)).toContain(solId);
  });
  it('uses the existing asset skeletons when initial balances are loading', () => {
    const rows = sections({ isLoadingUserAssets: true });
    expect(rows.some(row => row.type === CellType.LOADING_ASSETS)).toBe(true);
    expect(rows.some(row => row.type === CellType.RECEIVE_CARD)).toBe(false);
  });
});

it('pins and hides Solana IDs with the same list rules, retaining hidden rows in edit mode', () => {
  const id = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v_1399811149' as SolanaAssetId;
  const input = {
    sortedAssets: assetMap([evm('eth', '100')]),
    solanaBalances: [{ uniqueId: id, native: { balance: { amount: '0.1', display: '' } } }],
  };
  expect(split(sections({ ...input, pinnedCoins: { [id]: true } })).above).toEqual([id, 'eth']);
  const hidden = { ...input, hiddenAssets: new Set([id]) };
  expect(coinIds(sections(hidden))).toEqual(['eth']);
  expect(coinIds(sections({ ...hidden, isCoinListEdited: true }))).toEqual(['eth', id]);
});

it.each([false, true])('keeps positions and claimables visible while Solana loads (existing EVM tokens: %s)', hasEvmTokens => {
  const input = {
    isLoadingUserAssets: true,
    sortedAssets: assetMap(hasEvmTokens ? [evm('eth', '100')] : []),
    positions: { positions: { lending: { type: 'lending' } } } as unknown as WalletSectionsState['positions'],
    claimables: { claimables: [{ uniqueId: 'reward' }], totalValue: '$1' } as WalletSectionsState['claimables'],
  };
  const loaded = sections({ ...input, isLoadingEvmAssets: false });
  expect(loaded.some(row => row.type === CellType.POSITION)).toBe(true);
  expect(loaded.some(row => row.type === CellType.CLAIMABLE)).toBe(true);
  expect(loaded.some(row => row.type === CellType.LOADING_ASSETS)).toBe(!hasEvmTokens);
  expect(loaded.some(row => row.type === CellType.RECEIVE_CARD)).toBe(false);

  const loading = sections({ ...input, isLoadingEvmAssets: true });
  expect(loading.some(row => row.type === CellType.POSITION)).toBe(false);
  expect(loading.some(row => row.type === CellType.CLAIMABLE)).toBe(false);
  expect(loading.some(row => row.type === CellType.LOADING_ASSETS)).toBe(!hasEvmTokens);

  const refreshed = sections({ ...input, isLoadingEvmAssets: false });
  expect(refreshed).toEqual(loaded);
});
