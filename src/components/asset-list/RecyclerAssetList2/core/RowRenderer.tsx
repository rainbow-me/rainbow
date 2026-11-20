import React from 'react';

import { CashBalanceHeader } from '@/components/asset-list/RecyclerAssetList2/cash/CashBalanceHeader';
import { PerpsHeader } from '@/components/asset-list/RecyclerAssetList2/perps/PerpsHeader';
import { PerpsPositionRow } from '@/components/asset-list/RecyclerAssetList2/perps/PerpsPositionRow';
import { PolymarketHeader } from '@/components/asset-list/RecyclerAssetList2/polymarket/PolymarketHeader';
import { PolymarketPositionRow } from '@/components/asset-list/RecyclerAssetList2/polymarket/PolymarketPositionRow';
import { SectionAvailableBalance } from '@/components/asset-list/RecyclerAssetList2/SectionAvailableBalance';
import { TokensHeader } from '@/components/asset-list/RecyclerAssetList2/tokens/TokensHeader';
import { EthCard } from '@/components/cards/EthCard';
import { ReceiveAssetsCard } from '@/components/cards/ReceiveAssetsCard';
import { RotatingLearnCard } from '@/components/cards/RotatingLearnCard';
import { navigateToPerps } from '@/features/perps/utils/navigateToPerps';
import { usePolymarketNavigationStore } from '@/features/polymarket/navigation/polymarketNavigation';
import { navigateToPolymarket } from '@/features/polymarket/utils/navigateToPolymarket';
import { SolanaBalanceRow, SolanaBalancesStatus } from '@/features/solana/ui/SolanaBalanceRow';
import { assertNever } from '@/helpers/assertNever';
import Routes from '@/navigation/routesNames';

import { CoinDivider } from '../../../coin-divider';
import AssetListItemSkeleton from '../../AssetListItemSkeleton';
import { CardRowWrapper } from '../cards/CardRowWrapper';
import { PolymarketFeatureCard } from '../cards/PolymarketFeatureCard';
import { RnbwFeatureCard } from '../cards/RnbwFeatureCard';
import { Claimable } from '../Claimable';
import { ClaimablesListHeader } from '../ClaimablesListHeader';
import FastBalanceCoinRow from '../FastComponents/FastBalanceCoinRow';
import LegacyWrappedNFT from '../LegacyWrappedNFT';
import LegacyWrappedTokenFamilyHeader from '../LegacyWrappedTokenFamilyHeader';
import { NFTEmptyState } from '../NFTEmptyState';
import { NFTLoadingSkeleton } from '../NFTLoadingSkeleton';
import { ProfileActionButtonsRow } from '../profile-header/ProfileActionButtonsRow';
import { ProfileAvatarRow } from '../profile-header/ProfileAvatarRow';
import { ProfileBalanceRow } from '../profile-header/ProfileBalanceRow';
import { ProfileNameRow } from '../profile-header/ProfileNameRow';
import { ProfileRowWrapper } from '../profile-header/ProfileRowWrapper';
import { ProfileStickyHeader } from '../profile-header/ProfileStickyHeader';
import WrappedCollectiblesHeader from '../WrappedCollectiblesHeader';
import { WrappedNFT } from '../WrappedNFT';
import WrappedPosition from '../WrappedPosition';
import WrappedPositionsListHeader from '../WrappedPositionsListHeader';
import WrappedTokenFamilyHeader from '../WrappedTokenFamilyHeader';
import { DiscoverMoreButton } from './DiscoverMoreButton';
import { type ExtendedState } from './RawRecyclerList';
import {
  CellType,
  type ClaimableExtraData,
  type ClaimablesHeaderExtraData,
  type CoinDividerExtraData,
  type CoinExtraData,
  type LegacyNFTExtraData,
  type LegacyNFTFamilyExtraData,
  type NFTExtraData,
  type NFTFamilyExtraData,
  type PerpsBalanceExtraData,
  type PerpsPositionExtraData,
  type PolymarketBalanceExtraData,
  type PolymarketPositionExtraData,
  type PositionExtraData,
  type PositionHeaderExtraData,
  type SolanaCoinExtraData,
  type SolanaStatusExtraData,
} from './ViewTypes';

function rowRenderer(type: CellType, { uid }: { uid: string }, _: unknown, extendedState: ExtendedState) {
  const data = extendedState.additionalData[uid];
  switch (type) {
    case CellType.ASSETS_HEADER_SPACE_AFTER:
    case CellType.NFT_SPACE_AFTER:
    case CellType.NFTS_HEADER_SPACE_AFTER:
    case CellType.NFTS_HEADER_SPACE_BEFORE:
    case CellType.PROFILE_ACTION_BUTTONS_ROW_SPACE_AFTER:
    case CellType.PROFILE_AVATAR_ROW_SPACE_AFTER:
    case CellType.PROFILE_AVATAR_ROW_SPACE_BEFORE:
    case CellType.PROFILE_BALANCE_ROW_SPACE_AFTER:
    case CellType.PROFILE_NAME_ROW_SPACE_AFTER:
    case CellType.EMPTY_WALLET_SPACER:
    case CellType.BIG_EMPTY_WALLET_SPACER:
    case CellType.EMPTY_ROW:
    case CellType.POSITIONS_SPACE_AFTER:
    case CellType.POSITIONS_SPACE_BEFORE:
    case CellType.CLAIMABLES_SPACE_AFTER:
    case CellType.CLAIMABLES_SPACE_BEFORE:
    case CellType.SPACER:
      return null;
    case CellType.COIN_DIVIDER:
      return (
        <CoinDivider
          // @ts-expect-error - untyped js file
          balancesSum={(data as CoinDividerExtraData).value}
          defaultToEditButton={(data as CoinDividerExtraData).defaultToEditButton}
          extendedState={extendedState}
        />
      );
    case CellType.DISCOVER_MORE_BUTTON:
      return (
        <CardRowWrapper>
          <DiscoverMoreButton />
        </CardRowWrapper>
      );

    case CellType.RECEIVE_CARD:
      return (
        <CardRowWrapper>
          <ReceiveAssetsCard />
        </CardRowWrapper>
      );
    case CellType.ETH_CARD:
      return (
        <CardRowWrapper>
          <EthCard />
        </CardRowWrapper>
      );
    case CellType.LEARN_CARD:
      return (
        <CardRowWrapper>
          <RotatingLearnCard />
        </CardRowWrapper>
      );
    case CellType.POLYMARKET_FEATURE_CARD: {
      return (
        <CardRowWrapper>
          <PolymarketFeatureCard />
        </CardRowWrapper>
      );
    }
    case CellType.RNBW_FEATURE_CARD: {
      return (
        <CardRowWrapper>
          <RnbwFeatureCard />
        </CardRowWrapper>
      );
    }
    case CellType.PROFILE_STICKY_HEADER:
      return <ProfileStickyHeader />;
    case CellType.SOLANA_COIN:
      return <SolanaBalanceRow balance={(data as SolanaCoinExtraData).balance} currency={(data as SolanaCoinExtraData).currency} />;
    case CellType.SOLANA_STATUS:
      return <SolanaBalancesStatus message={(data as SolanaStatusExtraData).message} />;
    case CellType.COIN:
      return <FastBalanceCoinRow extendedState={extendedState} uniqueId={(data as CoinExtraData).uniqueId} />;
    case CellType.PROFILE_ACTION_BUTTONS_ROW:
      return (
        <ProfileRowWrapper>
          <ProfileActionButtonsRow />
        </ProfileRowWrapper>
      );
    case CellType.PROFILE_AVATAR_ROW:
      return (
        <ProfileRowWrapper>
          <ProfileAvatarRow />
        </ProfileRowWrapper>
      );
    case CellType.PROFILE_BALANCE_ROW:
      return (
        <ProfileRowWrapper>
          <ProfileBalanceRow />
        </ProfileRowWrapper>
      );
    case CellType.PROFILE_NAME_ROW:
      return (
        <ProfileRowWrapper>
          <ProfileNameRow testIDPrefix="profile-name" />
        </ProfileRowWrapper>
      );
    case CellType.NFTS_HEADER:
      return <WrappedCollectiblesHeader />;
    case CellType.NFTS_LOADING:
      return <NFTLoadingSkeleton />;
    case CellType.NFTS_EMPTY:
      return <NFTEmptyState />;
    case CellType.FAMILY_HEADER: {
      const { name, image, total, uid } = data as NFTFamilyExtraData;

      return (
        <WrappedTokenFamilyHeader
          image={image}
          name={name}
          testID={`token-family-header-${name}`}
          theme={extendedState.theme}
          total={total}
          uid={uid}
        />
      );
    }
    case CellType.LEGACY_FAMILY_HEADER: {
      const { name, image, total } = data as LegacyNFTFamilyExtraData;

      return (
        <LegacyWrappedTokenFamilyHeader
          image={image}
          name={name}
          testID={`token-family-header-${name}`}
          theme={extendedState.theme}
          total={total}
        />
      );
    }
    case CellType.LEGACY_NFT: {
      const { index, uniqueId } = data as LegacyNFTExtraData;
      return (
        <LegacyWrappedNFT
          externalAddress={extendedState.externalAddress}
          onPress={extendedState.onPressUniqueToken}
          placement={index % 2 === 0 ? 'left' : 'right'}
          uniqueId={uniqueId}
        />
      );
    }
    case CellType.NFT: {
      const { index, collectionId, uniqueId } = data as NFTExtraData;

      return (
        <WrappedNFT
          onPress={extendedState.onPressUniqueToken}
          placement={index % 2 === 0 ? 'left' : 'right'}
          index={index}
          uniqueId={uniqueId}
          collectionId={collectionId}
        />
      );
    }
    case CellType.POSITIONS_HEADER: {
      const { total } = data as PositionHeaderExtraData;
      return <WrappedPositionsListHeader total={total} />;
    }
    case CellType.POSITION: {
      const { position, index } = data as PositionExtraData;

      return <WrappedPosition placement={index % 2 === 0 ? 'left' : 'right'} position={position} />;
    }
    case CellType.CLAIMABLES_HEADER: {
      const { total } = data as ClaimablesHeaderExtraData;
      return <ClaimablesListHeader total={total} />;
    }
    case CellType.CLAIMABLE: {
      const { claimable } = data as ClaimableExtraData;

      return <Claimable claimable={claimable} />;
    }
    case CellType.CASH_BALANCE_HEADER: {
      return <CashBalanceHeader />;
    }
    case CellType.PERPS_HEADER: {
      return <PerpsHeader isDarkMode={extendedState.theme.isDarkMode} />;
    }
    case CellType.PERPS_BALANCE: {
      const { balance } = data as PerpsBalanceExtraData;
      return <SectionAvailableBalance balance={balance} isDarkMode={extendedState.theme.isDarkMode} onPress={navigateToPerps} />;
    }
    case CellType.PERPS_POSITION: {
      const { position } = data as PerpsPositionExtraData;
      return <PerpsPositionRow position={position} />;
    }
    case CellType.POLYMARKET_HEADER: {
      return <PolymarketHeader isDarkMode={extendedState.theme.isDarkMode} />;
    }
    case CellType.POLYMARKET_BALANCE: {
      const { balance } = data as PolymarketBalanceExtraData;
      return (
        <SectionAvailableBalance
          balance={balance}
          isDarkMode={extendedState.theme.isDarkMode}
          onPress={() => {
            usePolymarketNavigationStore.getState().navigate(Routes.POLYMARKET_ACCOUNT_SCREEN);
            navigateToPolymarket();
          }}
        />
      );
    }
    case CellType.POLYMARKET_POSITION: {
      const { position } = data as PolymarketPositionExtraData;
      return <PolymarketPositionRow position={position} />;
    }
    case CellType.TOKENS_HEADER: {
      return <TokensHeader />;
    }
    case CellType.LOADING_ASSETS:
      return <AssetListItemSkeleton />;
    default:
      assertNever(type);
  }
}

export default rowRenderer as (type: string | number, data: any) => React.ReactElement; // eslint-disable-line @typescript-eslint/no-explicit-any
