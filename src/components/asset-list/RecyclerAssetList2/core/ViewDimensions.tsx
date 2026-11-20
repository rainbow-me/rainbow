import { Platform } from 'react-native';

import { AssetListItemSkeletonHeight } from '@/components/asset-list/AssetListItemSkeleton';
import { POLYMARKET_FEATURE_CARD_HEIGHT } from '@/components/asset-list/RecyclerAssetList2/cards/PolymarketFeatureCard';
import { RNBW_FEATURE_CARD_HEIGHT } from '@/components/asset-list/RecyclerAssetList2/cards/RnbwFeatureCard';
import { DISCOVER_MORE_BUTTON_HEIGHT } from '@/components/asset-list/RecyclerAssetList2/core/DiscoverMoreButton';
import { CellType } from '@/components/asset-list/RecyclerAssetList2/core/ViewTypes';
import { ProfileActionButtonsRowHeight } from '@/components/asset-list/RecyclerAssetList2/profile-header/ProfileActionButtonsRow';
import {
  ProfileAvatarRowHeight,
  ProfileAvatarRowTopInset,
} from '@/components/asset-list/RecyclerAssetList2/profile-header/ProfileAvatarRow';
import { ProfileBalanceRowHeight } from '@/components/asset-list/RecyclerAssetList2/profile-header/ProfileBalanceRow';
import { ProfileNameRowHeight } from '@/components/asset-list/RecyclerAssetList2/profile-header/ProfileNameRow';
import { ProfileStickyHeaderHeight } from '@/components/asset-list/RecyclerAssetList2/profile-header/ProfileStickyHeader';
import { ETH_CARD_HEIGHT } from '@/components/cards/EthCard';
import { RECEIVE_CARD_HEIGHT } from '@/components/cards/ReceiveAssetsCard';
import { LEARN_CARD_HEIGHT } from '@/components/cards/RotatingLearnCard';
import { CoinDividerContainerHeight } from '@/components/coin-divider';
import { CoinRowHeight } from '@/components/coin-row';
import { TokenFamilyHeaderHeight } from '@/components/token-family';
import { CardSize, UniqueTokenCardMargin } from '@/components/unique-token/CardSize';
import { deviceUtils } from '@/utils/deviceUtils';

export const SectionHeaderHeight = 48;
export const CashBalanceHeaderHeight = 72;

type Dim = {
  width?: number;
  height: number;
};
export const ViewDimensions: Record<CellType, Dim> = {
  [CellType.EMPTY_ROW]: { height: 0 },
  [CellType.DISCOVER_MORE_BUTTON]: { height: DISCOVER_MORE_BUTTON_HEIGHT },
  [CellType.RECEIVE_CARD]: { height: RECEIVE_CARD_HEIGHT },
  [CellType.ETH_CARD]: { height: ETH_CARD_HEIGHT },
  [CellType.LEARN_CARD]: { height: LEARN_CARD_HEIGHT },
  [CellType.EMPTY_WALLET_SPACER]: { height: 20 },
  [CellType.BIG_EMPTY_WALLET_SPACER]: { height: 32 },
  [CellType.PROFILE_STICKY_HEADER]: { height: ProfileStickyHeaderHeight },
  [CellType.ASSETS_HEADER_SPACE_AFTER]: { height: 16 },
  [CellType.COIN]: { height: CoinRowHeight },
  [CellType.SOLANA_COIN]: { height: 70 },
  [CellType.SOLANA_STATUS]: { height: 44 },
  [CellType.COIN_DIVIDER]: { height: CoinDividerContainerHeight },
  [CellType.PROFILE_ACTION_BUTTONS_ROW]: {
    height: ProfileActionButtonsRowHeight - ProfileStickyHeaderHeight,
  },
  [CellType.PROFILE_ACTION_BUTTONS_ROW_SPACE_AFTER]: { height: 24 },
  [CellType.PROFILE_AVATAR_ROW]: { height: ProfileAvatarRowHeight },
  [CellType.PROFILE_AVATAR_ROW_SPACE_BEFORE]: {
    height: Platform.OS === 'ios' ? ProfileAvatarRowTopInset : ProfileAvatarRowTopInset * 2,
  },
  [CellType.PROFILE_AVATAR_ROW_SPACE_AFTER]: { height: 15 },
  [CellType.PROFILE_NAME_ROW]: { height: ProfileNameRowHeight },
  [CellType.PROFILE_NAME_ROW_SPACE_AFTER]: { height: 19 },
  [CellType.PROFILE_BALANCE_ROW]: { height: ProfileBalanceRowHeight },
  [CellType.PROFILE_BALANCE_ROW_SPACE_AFTER]: { height: 24 },
  [CellType.NFTS_HEADER]: { height: SectionHeaderHeight },
  [CellType.NFTS_HEADER_SPACE_BEFORE]: { height: 24 },
  [CellType.NFTS_HEADER_SPACE_AFTER]: { height: 6 },
  [CellType.LEGACY_FAMILY_HEADER]: { height: TokenFamilyHeaderHeight },
  [CellType.LEGACY_NFT]: { height: CardSize + UniqueTokenCardMargin, width: deviceUtils.dimensions.width / 2 - 0.1 },
  [CellType.FAMILY_HEADER]: { height: TokenFamilyHeaderHeight },
  [CellType.NFT]: {
    height: CardSize + UniqueTokenCardMargin,
    width: deviceUtils.dimensions.width / 2 - 0.1,
  },
  [CellType.NFTS_LOADING]: {
    height: TokenFamilyHeaderHeight * 5,
  },
  [CellType.NFTS_EMPTY]: {
    height: TokenFamilyHeaderHeight * 5,
  },
  [CellType.NFT_SPACE_AFTER]: { height: 5 },
  [CellType.LOADING_ASSETS]: { height: AssetListItemSkeletonHeight },
  [CellType.POSITIONS_HEADER]: { height: SectionHeaderHeight },
  [CellType.POSITIONS_SPACE_BEFORE]: { height: 10 },
  [CellType.POSITIONS_SPACE_AFTER]: { height: 24 },
  [CellType.POSITION]: {
    height: 130,
    width: deviceUtils.dimensions.width / 2 - 0.1,
  },
  [CellType.CLAIMABLES_HEADER]: { height: SectionHeaderHeight },
  [CellType.CLAIMABLES_SPACE_BEFORE]: { height: 10 },
  [CellType.CLAIMABLES_SPACE_AFTER]: { height: 3 },
  [CellType.CLAIMABLE]: {
    height: 60,
    width: deviceUtils.dimensions.width,
  },
  [CellType.CASH_BALANCE_HEADER]: { height: CashBalanceHeaderHeight },
  [CellType.PERPS_HEADER]: { height: SectionHeaderHeight },
  [CellType.PERPS_BALANCE]: {
    height: 48,
    width: deviceUtils.dimensions.width,
  },
  [CellType.PERPS_POSITION]: {
    height: 65,
    width: deviceUtils.dimensions.width,
  },
  [CellType.POLYMARKET_HEADER]: { height: SectionHeaderHeight },
  [CellType.POLYMARKET_BALANCE]: {
    height: 48,
    width: deviceUtils.dimensions.width,
  },
  [CellType.POLYMARKET_POSITION]: {
    height: 76,
    width: deviceUtils.dimensions.width,
  },
  [CellType.POLYMARKET_FEATURE_CARD]: { height: POLYMARKET_FEATURE_CARD_HEIGHT },
  [CellType.RNBW_FEATURE_CARD]: { height: RNBW_FEATURE_CARD_HEIGHT },
  [CellType.TOKENS_HEADER]: { height: SectionHeaderHeight },
  [CellType.SPACER]: { height: 0 }, // Height is set from data
};
