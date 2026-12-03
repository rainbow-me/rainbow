import { createSelector } from 'reselect';

import { type ParsedSearchAsset, type UniqueId } from '@/__swaps__/types/assets';
import { type AssetListType } from '@/components/asset-list/RecyclerAssetList2';
import { CellType, type CellTypes } from '@/components/asset-list/RecyclerAssetList2/core/ViewTypes';
import type { UniqueAsset } from '@/entities/uniqueAssets';
import { type useExperimentalConfig } from '@/features/config/hooks/experimentalHooks';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { type Network } from '@/features/network/types/backendNetworks';
import { type PerpsWalletListData } from '@/features/perps/types';
import { type PolymarketWalletListData } from '@/features/polymarket/types';
import { type RainbowPositions } from '@/features/positions/types';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { type BooleanMap } from '@/hooks/useCoinListEditOptions';
import { type Language } from '@/languages';
import { type ClaimablesStore } from '@/state/claimables/claimables';
import { type Collection, type CollectionId } from '@/state/nfts/types';

import { buildBriefCoinsList, buildBriefUniqueTokenList, type CoinListAsset } from './assets';

const CONTENT_PLACEHOLDER: CellTypes[] = [
  { type: CellType.LOADING_ASSETS, uid: 'loadings-asset-1' },
  { type: CellType.LOADING_ASSETS, uid: 'loadings-asset-2' },
  { type: CellType.LOADING_ASSETS, uid: 'loadings-asset-3' },
  { type: CellType.LOADING_ASSETS, uid: 'loadings-asset-4' },
  { type: CellType.LOADING_ASSETS, uid: 'loadings-asset-5' },
];

const EMPTY_WALLET_CONTENT: CellTypes[] = [
  {
    type: CellType.RECEIVE_CARD,
    uid: 'receive_card',
  },
  { type: CellType.EMPTY_WALLET_SPACER, uid: 'empty-wallet-spacer-1' },
  { type: CellType.ETH_CARD, uid: 'eth-card' },
  { type: CellType.EMPTY_WALLET_SPACER, uid: 'empty-wallet-spacer-2' },
  {
    type: CellType.LEARN_CARD,
    uid: 'learn-card',
  },
  { type: CellType.BIG_EMPTY_WALLET_SPACER, uid: 'big-empty-wallet-spacer-2' },
];

const EMPTY_WALLET_CONTENT_WITH_DISCOVER: CellTypes[] = [
  ...EMPTY_WALLET_CONTENT,
  {
    type: CellType.DISCOVER_MORE_BUTTON,
    uid: 'discover-home-button',
  },
];

const ONLY_NFTS_CONTENT: CellTypes[] = [{ type: CellType.ETH_CARD, uid: 'eth-card' }];
const EMPTY_ARRAY: CellTypes[] = [];
const EMPTY_SOLANA_BALANCES: Pick<SolanaBalance, 'uniqueId' | 'value'>[] = [];

export type WalletSectionsState = {
  sortedAssets: Map<UniqueId, ParsedSearchAsset>;
  solanaBalances?: Pick<SolanaBalance, 'uniqueId' | 'value'>[];
  accountBalanceDisplay: string | undefined;
  hiddenAssets: Set<UniqueId>;
  isCoinListEdited: boolean;
  isLoadingUserAssets: boolean;
  isLoadingEvmAssets: boolean;
  isLoadingBalance: boolean;
  isReadOnlyWallet: boolean;
  hiddenTokens: string[];
  listType?: AssetListType;
  language: Language;
  network: Network;
  nativeCurrency: NativeCurrencyKey;
  pinnedCoins: BooleanMap;
  sellingTokens?: UniqueAsset[];
  experimentalConfig: ReturnType<typeof useExperimentalConfig>;
  showcaseTokens: string[];
  collections: Map<CollectionId, Collection> | null;
  discoverEnabled: boolean;
  isFetchingNfts: boolean;
  positions: RainbowPositions | null;
  claimables: ClaimablesStore | null;
  perpsData: PerpsWalletListData;
  polymarketData: PolymarketWalletListData;
  rnbwRewardsEnabled: boolean;
  cashBalanceEnabled: boolean;
  hasMoreCollections: boolean;
  isShowcaseDataMigrated: boolean;
  isHiddenDataMigrated: boolean;
  isDismissedPerpsFeatureCard?: boolean;
  isDismissedPolymarketFeatureCard?: boolean;
  isDismissedRnbwFeatureCard?: boolean;
};

const solanaBalancesSelector = (state: WalletSectionsState) => state.solanaBalances ?? EMPTY_SOLANA_BALANCES;
const sortedAssetsSelector = (state: WalletSectionsState) => state.sortedAssets;
const accountBalanceDisplaySelector = (state: WalletSectionsState) => state.accountBalanceDisplay;
const hiddenAssetsSelector = (state: WalletSectionsState) => state.hiddenAssets;
const isCoinListEditedSelector = (state: WalletSectionsState) => state.isCoinListEdited;
const isLoadingEvmAssetsSelector = (state: WalletSectionsState) => state.isLoadingEvmAssets;
const isLoadingUserAssetsSelector = (state: WalletSectionsState) => state.isLoadingUserAssets;
const isLoadingBalanceSelector = (state: WalletSectionsState) => state.isLoadingBalance;
const nativeCurrencySelector = (state: WalletSectionsState) => state.nativeCurrency;
const pinnedCoinsSelector = (state: WalletSectionsState) => state.pinnedCoins;
const sellingTokensSelector = (state: WalletSectionsState) => state.sellingTokens;
const showcaseTokensSelector = (state: WalletSectionsState) => state.showcaseTokens;
const hiddenTokensSelector = (state: WalletSectionsState) => state.hiddenTokens;
const collectionsSelector = (state: WalletSectionsState) => state.collections;
const discoverEnabledSelector = (state: WalletSectionsState) => state.discoverEnabled;
const isFetchingNftsSelector = (state: WalletSectionsState) => state.isFetchingNfts;
const positionsSelector = (state: WalletSectionsState) => state.positions;
const claimablesSelector = (state: WalletSectionsState) => state.claimables;
const perpsDataSelector = (state: WalletSectionsState) => state.perpsData;
const polymarketDataSelector = (state: WalletSectionsState) => state.polymarketData;
const rnbwRewardsEnabledSelector = (state: WalletSectionsState) => state.rnbwRewardsEnabled;
const cashBalanceEnabledSelector = (state: WalletSectionsState) => state.cashBalanceEnabled;
const hasMoreCollectionsSelector = (state: WalletSectionsState) => state.hasMoreCollections;
const isShowcaseDataMigratedSelector = (state: WalletSectionsState) => state.isShowcaseDataMigrated;
const isHiddenDataMigratedSelector = (state: WalletSectionsState) => state.isHiddenDataMigrated;
const listTypeSelector = (state: WalletSectionsState) => state.listType;
const isReadOnlyWalletSelector = (state: WalletSectionsState) => state.isReadOnlyWallet;
const isDismissedPerpsFeatureCardSelector = (state: WalletSectionsState) => state.isDismissedPerpsFeatureCard;
const isDismissedPolymarketFeatureCardSelector = (state: WalletSectionsState) => state.isDismissedPolymarketFeatureCard;
const isDismissedRnbwFeatureCardSelector = (state: WalletSectionsState) => state.isDismissedRnbwFeatureCard;

interface BalanceSectionData {
  headerSection: CellTypes[];
  contentSection: CellTypes[];
  isEmpty: boolean;
}

interface BriefWalletSectionsResult {
  briefSectionsData: CellTypes[];
  isEmpty: boolean;
}

interface BalanceSectionResult {
  headerSection: CellTypes[];
  contentSection: CellTypes[];
  isEmpty: boolean;
}

export interface BriefCoinsListResult {
  briefAssets: CellTypes[];
  totalBalancesValue: string | number;
}

const buildBriefWalletSections = (
  balanceSectionData: BalanceSectionData,
  uniqueTokenFamiliesSection: CellTypes[],
  claimables: ClaimablesStore | null,
  positions: RainbowPositions | null,
  perpsData: PerpsWalletListData,
  polymarketData: PolymarketWalletListData,
  rnbwRewardsEnabled: boolean,
  cashBalanceEnabled: boolean,
  isLoadingEvmAssets: boolean,
  isDismissedPerpsFeatureCard?: boolean,
  isDismissedPolymarketFeatureCard?: boolean,
  isDismissedRnbwFeatureCard?: boolean
): BriefWalletSectionsResult => {
  const { isEmpty, headerSection, contentSection } = balanceSectionData;

  // TODO: How to deal with this now that we have perps and polymarket similar data types? Should wait for Christian's wallet list refactor?
  const positionsSection = withPositionsSection(positions, isLoadingEvmAssets);
  const claimablesSection = withClaimablesSection(claimables, isLoadingEvmAssets);
  const perpsSection = withPerpsSection(perpsData);
  const polymarketSection = withPolymarketSection(polymarketData);
  const hasPerpsContent = (perpsData?.hasBalance || perpsData?.hasPositions) && perpsData.enabled;
  const hasPolymarketContent = (polymarketData?.hasBalance || polymarketData?.hasPositions) && polymarketData.enabled;
  const shouldShowRnbwFeatureCard = rnbwRewardsEnabled && !isDismissedRnbwFeatureCard;
  const rnbwFeatureCardSection = shouldShowRnbwFeatureCard ? withRnbwFeatureCardSection() : EMPTY_ARRAY;
  // const shouldShowPolymarketFeatureCard = polymarketData?.enabled && !isDismissedPolymarketFeatureCard;
  // const polymarketFeatureCardSection = shouldShowPolymarketFeatureCard ? withPolymarketFeatureCardSection() : [];
  // NOTE: Only showing RNBW feature card for now. Polymarket logic preserved for future use.
  const featureCardSection = [...rnbwFeatureCardSection];
  const cashBalanceSection = cashBalanceEnabled ? CASH_BALANCE_SECTION : EMPTY_ARRAY;
  const tokensHeaderSection = withTokensHeaderSection({ contentSection, perpsSection });

  // Sections above are fixed-position and unconditional relative to one another; only the
  // ordering of perps/polymarket/content below varies by which of them has content to show.
  const prefixSections = [...headerSection, ...featureCardSection, ...cashBalanceSection];

  if (hasPerpsContent && hasPolymarketContent) {
    return {
      briefSectionsData: [
        ...prefixSections,
        ...perpsSection,
        ...polymarketSection,
        ...tokensHeaderSection,
        ...contentSection,
        ...claimablesSection,
        ...positionsSection,
        ...uniqueTokenFamiliesSection,
      ],
      isEmpty,
    };
  }
  if (hasPerpsContent && !hasPolymarketContent) {
    return {
      briefSectionsData: [
        ...prefixSections,
        ...perpsSection,
        ...tokensHeaderSection,
        ...contentSection,
        ...polymarketSection,
        ...claimablesSection,
        ...positionsSection,
        ...uniqueTokenFamiliesSection,
      ],
      isEmpty,
    };
  }
  return {
    briefSectionsData: [
      ...prefixSections,
      ...contentSection,
      ...perpsSection,
      ...polymarketSection,
      ...claimablesSection,
      ...positionsSection,
      ...uniqueTokenFamiliesSection,
    ],
    isEmpty,
  };
};

const withRnbwFeatureCardSection = (): CellTypes[] => {
  return [
    {
      type: CellType.SPACER,
      uid: 'rnbw-feature-card-before-spacer',
      height: 16,
    },
    {
      type: CellType.RNBW_FEATURE_CARD,
      uid: 'rnbw-feature-card',
    },
    {
      type: CellType.SPACER,
      uid: 'rnbw-feature-card-after-spacer',
      height: 24,
    },
  ];
};

const CASH_BALANCE_SECTION: CellTypes[] = [
  {
    type: CellType.CASH_BALANCE_HEADER,
    uid: 'cash-balance-header',
  },
];

const withPositionsSection = (positions: RainbowPositions | null, isLoadingUserAssets: boolean): CellTypes[] => {
  if (isLoadingUserAssets || !positions?.positions || Object.keys(positions.positions).length === 0) return [];

  const positionSectionItems: CellTypes[] = Object.values(positions.positions).map((position, index) => {
    return {
      type: CellType.POSITION,
      position,
      uid: `position-${position.type}`,
      index,
    };
  });

  return [
    {
      type: CellType.POSITIONS_SPACE_BEFORE,
      uid: 'positions-spacer-before',
    },
    {
      type: CellType.POSITIONS_HEADER,
      uid: 'positions-header',
      total: positions.totals?.total?.display,
    },
    ...positionSectionItems,
  ];
};

const withClaimablesSection = (claimables: ClaimablesStore | null, isLoadingUserAssets: boolean): CellTypes[] => {
  if (isLoadingUserAssets || !claimables?.claimables?.length) return [];

  const claimableSectionItems: CellTypes[] = claimables.claimables.map(claimable => {
    return {
      type: CellType.CLAIMABLE,
      claimable,
      uid: `claimable-${claimable.uniqueId}`,
    };
  });

  return [
    {
      type: CellType.CLAIMABLES_SPACE_BEFORE,
      uid: 'claimables-spacer-before',
    },
    {
      type: CellType.CLAIMABLES_HEADER,
      uid: 'claimables-header',
      total: claimables.totalValue,
    },
    {
      type: CellType.CLAIMABLES_SPACE_AFTER,
      uid: 'claimables-spacer-after',
    },
    ...claimableSectionItems,
  ];
};

const withPerpsSection = (perpsData: PerpsWalletListData): CellTypes[] => {
  if (!perpsData.enabled) return [];

  const perpsSectionItems: CellTypes[] = [];
  const hasPerpsContent = perpsData.hasBalance || perpsData.hasPositions;

  // Always show the balance if there are positions even if balance is zero
  if (hasPerpsContent) {
    perpsSectionItems.push({
      type: CellType.PERPS_BALANCE,
      balance: perpsData.balance,
      uid: 'perps-balance',
    });
  }

  if (perpsData.hasPositions) {
    perpsData.positions.forEach((position, index) => {
      perpsSectionItems.push({
        type: CellType.PERPS_POSITION,
        position,
        uid: `perps-position-${position.symbol}-${index}`,
        index,
      });
    });
  }

  return hasPerpsContent
    ? [
        {
          type: CellType.PERPS_HEADER,
          uid: 'perps-header',
        },
        ...perpsSectionItems,
      ]
    : [
        {
          type: CellType.SPACER,
          uid: 'perps-header-spacer',
          height: 8,
        },
        {
          type: CellType.PERPS_HEADER,
          uid: 'perps-header',
        },
      ];
};

const withPolymarketSection = (polymarketData: PolymarketWalletListData): CellTypes[] => {
  if (!polymarketData.enabled) return [];

  const polymarketSectionItems: CellTypes[] = [];
  const hasPolymarketContent = polymarketData.hasBalance || polymarketData.hasPositions;

  // Always show the balance if there are positions even if balance is zero
  if (hasPolymarketContent) {
    polymarketSectionItems.push({
      type: CellType.POLYMARKET_BALANCE,
      balance: polymarketData.balance,
      uid: 'polymarket-balance',
    });
  }

  if (polymarketData.hasPositions) {
    polymarketData.positions.forEach((position, index) => {
      polymarketSectionItems.push({
        type: CellType.POLYMARKET_POSITION,
        position,
        uid: `polymarket-position-${position.slug}-${index}`,
        index,
      });
    });
  }

  return hasPolymarketContent
    ? [
        {
          type: CellType.POLYMARKET_HEADER,
          uid: 'polymarket-header',
        },
        ...polymarketSectionItems,
      ]
    : [
        {
          type: CellType.SPACER,
          uid: 'perps-header-spacer',
          height: 8,
        },
        {
          type: CellType.POLYMARKET_HEADER,
          uid: 'polymarket-header',
        },
      ];
};

const withTokensHeaderSection = ({
  contentSection,
  perpsSection,
}: {
  contentSection: CellTypes[];
  perpsSection: CellTypes[];
}): CellTypes[] => {
  // Only show tokens header if we have token content (not empty wallet state)
  const hasTokenContent = contentSection.some(
    item =>
      item.type === CellType.COIN ||
      item.type === CellType.SOLANA_COIN ||
      item.type === CellType.COIN_DIVIDER ||
      item.type === CellType.LOADING_ASSETS
  );
  const hasPerpsContent = perpsSection[0]?.type !== CellType.EMPTY_ROW;

  if (!hasTokenContent || !hasPerpsContent) return [];

  return [
    {
      type: CellType.SPACER,
      uid: 'tokens-header-spacer-after',
      height: 10,
    },
    {
      type: CellType.TOKENS_HEADER,
      uid: 'tokens-header',
    },
  ];
};

const withBriefBalanceSection = (
  sortedAssets: Map<UniqueId, ParsedSearchAsset>,
  isLoadingUserAssets: boolean,
  isLoadingBalance: boolean,
  accountBalanceDisplay: string | undefined,
  nativeCurrency: NativeCurrencyKey,
  isCoinListEdited: boolean,
  pinnedCoins: BooleanMap,
  hiddenAssets: Set<UniqueId>,
  collections: Map<CollectionId, Collection> | null,
  discoverEnabled: boolean,
  solanaBalances: Pick<SolanaBalance, 'uniqueId' | 'value'>[]
): BalanceSectionResult => {
  const assets: Map<UniqueId, CoinListAsset> = solanaBalances.length
    ? new Map(
        [
          ...sortedAssets.values(),
          ...solanaBalances.map(balance => ({
            uniqueId: balance.uniqueId,
            native: { balance: { amount: balance.value ?? '0' } },
            cellType: CellType.SOLANA_COIN as const,
          })),
        ]
          .sort((a, b) => (Number(b.native?.balance?.amount) || 0) - (Number(a.native?.balance?.amount) || 0))
          .map(asset => [asset.uniqueId, asset])
      )
    : sortedAssets;
  const { briefAssets } = buildBriefCoinsList(assets, nativeCurrency, isCoinListEdited, pinnedCoins, hiddenAssets);

  const hasTokens = briefAssets?.length || solanaBalances.length;
  const hasNFTs = (collections?.size ?? 0) > 0;
  const hasNFTsOnly = !hasTokens && hasNFTs;

  const isEmpty = !hasTokens && !hasNFTs;
  const shouldHideBalanceRow = !isLoadingUserAssets && !isLoadingBalance && !hasTokens;

  const balanceSection: CellTypes[] = shouldHideBalanceRow
    ? []
    : [
        {
          type: CellType.PROFILE_BALANCE_ROW,
          uid: 'profile-balance',
          value: accountBalanceDisplay,
          isLoadingBalance,
        },
        {
          type: CellType.PROFILE_BALANCE_ROW_SPACE_AFTER,
          uid: 'profile-balance-space-after',
        },
      ];

  let spacer: CellTypes[] = [];
  if (!hasTokens) {
    spacer = [
      {
        type: CellType.BIG_EMPTY_WALLET_SPACER,
        uid: 'big-empty-wallet-spacer-1',
      },
    ];
  } else {
    spacer = [
      {
        type: CellType.PROFILE_ACTION_BUTTONS_ROW_SPACE_AFTER,
        uid: 'profile-action-buttons-space-after',
        value: accountBalanceDisplay,
      },
    ];
  }

  const header: CellTypes[] = [
    {
      type: CellType.PROFILE_STICKY_HEADER,
      uid: 'assets-profile-header-compact',
    },
    {
      type: CellType.PROFILE_AVATAR_ROW_SPACE_BEFORE,
      uid: 'profile-avatar-space-before',
    },
    {
      type: CellType.PROFILE_AVATAR_ROW,
      uid: 'profile-avatar',
    },
    {
      type: CellType.PROFILE_AVATAR_ROW_SPACE_AFTER,
      uid: 'profile-avatar-space-after',
    },
    {
      type: CellType.PROFILE_NAME_ROW,
      uid: 'profile-name',
    },
    {
      type: CellType.PROFILE_NAME_ROW_SPACE_AFTER,
      uid: 'profile-name-space-after',
    },
    ...balanceSection,
    {
      type: CellType.PROFILE_ACTION_BUTTONS_ROW,
      uid: 'profile-action-buttons',
      value: accountBalanceDisplay,
    },
    ...spacer,
  ];

  let content: CellTypes[] = CONTENT_PLACEHOLDER;

  if (hasTokens) {
    content = briefAssets;
  } else if (isLoadingUserAssets) {
    content = CONTENT_PLACEHOLDER;
  } else if (hasNFTsOnly) {
    content = ONLY_NFTS_CONTENT;
  } else if (isEmpty) {
    content = discoverEnabled ? EMPTY_WALLET_CONTENT_WITH_DISCOVER : EMPTY_WALLET_CONTENT;
  }

  const result = {
    headerSection: header,
    contentSection: content,
    isEmpty,
  };

  return result;
};

const briefUniqueTokenDataSelector = createSelector(
  [
    collectionsSelector,
    sellingTokensSelector,
    showcaseTokensSelector,
    hiddenTokensSelector,
    listTypeSelector,
    isFetchingNftsSelector,
    hasMoreCollectionsSelector,
    isShowcaseDataMigratedSelector,
    isHiddenDataMigratedSelector,
    isReadOnlyWalletSelector,
  ],
  buildBriefUniqueTokenList
);

const briefBalanceSectionSelector = createSelector(
  [
    sortedAssetsSelector,
    isLoadingUserAssetsSelector,
    isLoadingBalanceSelector,
    accountBalanceDisplaySelector,
    nativeCurrencySelector,
    isCoinListEditedSelector,
    pinnedCoinsSelector,
    hiddenAssetsSelector,
    collectionsSelector,
    discoverEnabledSelector,
    solanaBalancesSelector,
  ],
  withBriefBalanceSection
);

export const buildBriefWalletSectionsSelector = createSelector(
  [
    briefBalanceSectionSelector,
    briefUniqueTokenDataSelector,
    claimablesSelector,
    positionsSelector,
    perpsDataSelector,
    polymarketDataSelector,
    rnbwRewardsEnabledSelector,
    cashBalanceEnabledSelector,
    isLoadingEvmAssetsSelector,
    isDismissedPerpsFeatureCardSelector,
    isDismissedPolymarketFeatureCardSelector,
    isDismissedRnbwFeatureCardSelector,
  ],
  buildBriefWalletSections
);
