import { type RecyclerListView, type RecyclerListViewProps } from 'recyclerlistview';
import { type RecyclerListViewState } from 'recyclerlistview/dist/reactnative/core/RecyclerListView';

import type { UniqueAsset } from '@/entities/uniqueAssets';
import { type NativeCurrencyKey } from '@/features/currency/types';
import { type PerpsPosition } from '@/features/perps/types';
import { type PolymarketPosition } from '@/features/polymarket/types';
import { type RainbowPosition } from '@/features/positions/types';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { type NftCollectionSortCriterion } from '@/graphql/__generated__/arc';
import { type Claimable } from '@/resources/addys/claimables/types';

export enum CellType {
  ASSETS_HEADER_SPACE_AFTER = 'ASSETS_HEADER_SPACE_AFTER',
  COIN = 'COIN',
  SOLANA_COIN = 'SOLANA_COIN',
  SOLANA_STATUS = 'SOLANA_STATUS',
  COIN_DIVIDER = 'COIN_DIVIDER',
  PROFILE_ACTION_BUTTONS_ROW = 'PROFILE_ACTION_BUTTONS_ROW',
  PROFILE_ACTION_BUTTONS_ROW_SPACE_AFTER = 'PROFILE_ACTION_BUTTONS_ROW_SPACE_AFTER',
  PROFILE_AVATAR_ROW = 'PROFILE_AVATAR_ROW',
  PROFILE_AVATAR_ROW_SPACE_BEFORE = 'PROFILE_AVATAR_ROW_SPACE_BEFORE',
  PROFILE_AVATAR_ROW_SPACE_AFTER = 'PROFILE_AVATAR_ROW_SPACE_AFTER',
  PROFILE_BALANCE_ROW = 'PROFILE_BALANCE_ROW',
  PROFILE_BALANCE_ROW_SPACE_AFTER = 'PROFILE_BALANCE_ROW_SPACE_AFTER',
  PROFILE_NAME_ROW = 'PROFILE_NAME_ROW',
  PROFILE_NAME_ROW_SPACE_AFTER = 'PROFILE_NAME_ROW_SPACE_AFTER',
  PROFILE_STICKY_HEADER = 'PROFILE_STICKY_HEADER',
  NFTS_HEADER = 'NFTS_HEADER',
  NFTS_LOADING = 'NFTS_LOADING',
  NFTS_EMPTY = 'NFTS_EMPTY',
  NFTS_HEADER_SPACE_BEFORE = 'NFTS_HEADER_SPACE_BEFORE',
  NFTS_HEADER_SPACE_AFTER = 'NFTS_HEADER_SPACE_AFTER',
  FAMILY_HEADER = 'FAMILY_HEADER',
  NFT = 'NFT',
  NFT_SPACE_AFTER = 'NFT_SPACE_AFTER',

  // @deprecated - use NFT instead
  LEGACY_NFT = 'LEGACY_NFT',
  // @deprecated - use FAMILY_HEADER instead
  LEGACY_FAMILY_HEADER = 'LEGACY_FAMILY_HEADER',

  POSITIONS_SPACE_BEFORE = 'POSITIONS_SPACE_BEFORE',
  POSITIONS_HEADER = 'POSITIONS_HEADER',
  POSITION = 'POSITION',
  POSITIONS_SPACE_AFTER = 'POSITIONS_SPACE_AFTER',

  CLAIMABLES_SPACE_BEFORE = 'CLAIMABLES_SPACE_BEFORE',
  CLAIMABLES_HEADER = 'CLAIMABLES_HEADER',
  CLAIMABLE = 'CLAIMABLE',
  CLAIMABLES_SPACE_AFTER = 'CLAIMABLES_SPACE_AFTER',

  CASH_BALANCE_HEADER = 'CASH_BALANCE_HEADER',

  PERPS_HEADER = 'PERPS_HEADER',
  PERPS_BALANCE = 'PERPS_BALANCE',
  PERPS_POSITION = 'PERPS_POSITION',

  TOKENS_HEADER = 'TOKENS_HEADER',

  POLYMARKET_HEADER = 'POLYMARKET_HEADER',
  POLYMARKET_BALANCE = 'POLYMARKET_BALANCE',
  POLYMARKET_POSITION = 'POLYMARKET_POSITION',
  POLYMARKET_FEATURE_CARD = 'POLYMARKET_FEATURE_CARD',
  RNBW_FEATURE_CARD = 'RNBW_FEATURE_CARD',

  LOADING_ASSETS = 'LOADING_ASSETS',
  RECEIVE_CARD = 'RECEIVE_CARD',
  ETH_CARD = 'ETH_CARD',
  LEARN_CARD = 'LEARN_CARD',
  DISCOVER_MORE_BUTTON = 'DISCOVER_MORE_BUTTON',
  EMPTY_WALLET_SPACER = 'EMPTY_WALLET_SPACER',
  BIG_EMPTY_WALLET_SPACER = 'BIG_EMPTY_WALLET_SPACER',
  EMPTY_ROW = 'EMPTY_ROW',

  SPACER = 'SPACER',
}
export type RecyclerListViewRef = RecyclerListView<RecyclerListViewProps, RecyclerListViewState>;

export type BaseCellType = { type: CellType; uid: string; hidden?: boolean };

export type CoinDividerExtraData = {
  type: CellType.COIN_DIVIDER;
  value: number;
  defaultToEditButton: boolean;
};

export type NFTsHeaderExtraData = {
  type: CellType.NFTS_HEADER;
  nftSort: NftCollectionSortCriterion;
};

export type NFTsOtherData = {
  type: CellType.NFTS_HEADER_SPACE_AFTER | CellType.NFT_SPACE_AFTER | CellType.NFTS_EMPTY | CellType.NFTS_LOADING;
};

export type AssetsHeaderExtraData = {
  type: CellType.PROFILE_BALANCE_ROW;
  value: string;
  isLoadingBalance: boolean;
};
export type SolanaCoinExtraData = { type: CellType.SOLANA_COIN; balance: SolanaBalance; currency: NativeCurrencyKey };
export type SolanaStatusExtraData = { type: CellType.SOLANA_STATUS; message: string };

export type CoinExtraData = { type: CellType.COIN; uniqueId: string };
export type NFTExtraData = {
  type: CellType.NFT;
  index: number;
  uniqueId?: string;
  collectionId: string;
  onPressUniqueToken?: (asset: UniqueAsset) => void;
};

export type LegacyNFTExtraData = {
  type: CellType.LEGACY_NFT;
  index: number;
  uniqueId: string;
  onPressUniqueToken?: (asset: UniqueAsset) => void;
};

export type PositionExtraData = {
  type: CellType.POSITION;
  position: RainbowPosition;
  index: number;
};
export type PositionHeaderExtraData = {
  total: string;
};
export type ClaimableExtraData = {
  type: CellType.CLAIMABLE;
  claimable: Claimable;
};
export type ClaimablesHeaderExtraData = {
  total: string;
};

export type CashBalanceHeaderExtraData = {
  type: CellType.CASH_BALANCE_HEADER;
};
export type PerpsBalanceExtraData = {
  type: CellType.PERPS_BALANCE;
  balance: string;
};
export type PerpsPositionExtraData = {
  type: CellType.PERPS_POSITION;
  position: PerpsPosition;
  index: number;
};
export type PerpsHeaderExtraData = {
  type: CellType.PERPS_HEADER;
};
export type PolymarketBalanceExtraData = {
  type: CellType.POLYMARKET_BALANCE;
  balance: string;
};
export type PolymarketPositionExtraData = {
  type: CellType.POLYMARKET_POSITION;
  position: PolymarketPosition;
  index: number;
};
export type PolymarketFeatureCardExtraData = {
  type: CellType.POLYMARKET_FEATURE_CARD;
};
export type RnbwFeatureCardExtraData = {
  type: CellType.RNBW_FEATURE_CARD;
};

export type TokensHeaderExtraData = {
  type: CellType.TOKENS_HEADER;
};

export type LegacyNFTFamilyExtraData = {
  type: CellType.LEGACY_FAMILY_HEADER;
  name: string;
  total?: number;
  image?: string;
};

export type NFTFamilyExtraData = {
  type: CellType.FAMILY_HEADER;
  name: string;
  total?: number;
  image?: string;
  uid: string;
};

export type ProfileActionButtonsRowExtraData = {
  type: CellType.PROFILE_ACTION_BUTTONS_ROW | CellType.PROFILE_ACTION_BUTTONS_ROW_SPACE_AFTER;
  value: string | undefined;
};

export type LoadingAssetsSection = {
  type: CellType.LOADING_ASSETS;
};

export type SpacerExtraData = {
  type: CellType.SPACER;
  height: number;
};

export type CellExtraData =
  | LoadingAssetsSection
  | NFTFamilyExtraData
  | LegacyNFTFamilyExtraData
  | CoinDividerExtraData
  | CoinExtraData
  | SolanaCoinExtraData
  | SolanaStatusExtraData
  | NFTExtraData
  | LegacyNFTExtraData
  | NFTsHeaderExtraData
  | NFTsOtherData
  | AssetsHeaderExtraData
  | PositionExtraData
  | PositionHeaderExtraData
  | ClaimableExtraData
  | ClaimablesHeaderExtraData
  | CashBalanceHeaderExtraData
  | PerpsBalanceExtraData
  | PerpsPositionExtraData
  | PerpsHeaderExtraData
  | PolymarketBalanceExtraData
  | PolymarketPositionExtraData
  | PolymarketFeatureCardExtraData
  | RnbwFeatureCardExtraData
  | TokensHeaderExtraData
  | ProfileActionButtonsRowExtraData
  | SpacerExtraData;

export type CellTypes = BaseCellType | (CellExtraData & BaseCellType);
