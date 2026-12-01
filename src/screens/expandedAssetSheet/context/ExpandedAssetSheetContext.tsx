import React, { createContext, useContext, useMemo } from 'react';

import chroma from 'chroma-js';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

import { type UniqueId } from '@/__swaps__/types/assets';
import { extractColorValueForColors } from '@/__swaps__/utils/swaps';
import { type EnrichedExchangeAsset } from '@/components/ExchangeAssetList';
import { useColorMode } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { getUniqueId } from '@/entities/assetId';
import type { ParsedAddressAsset } from '@/entities/tokens';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { selectSolanaBalance, useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { solanaSheetAsset } from '@/features/solana/ui/solanaSheetAsset';
import { time } from '@/framework/core/utils/time';
import { type Token } from '@/graphql/__generated__/metadata';
import { isNativeAsset } from '@/handlers/assets';
import useAccountAsset from '@/hooks/useAccountAsset';
import useAdditionalAssetData, { type TokenMetadata } from '@/hooks/useAdditionalAssetData';
import useColorForAsset from '@/hooks/useColorForAsset';
import * as i18n from '@/languages';
import { useExternalToken, type FormattedExternalAsset } from '@/resources/assets/externalAssetsQuery';
import { getAssetClassification, type AssetClassification } from '@/screens/expandedAssetSheet/utils/assetClassification';
import { useSuperTokenStore } from '@/screens/token-launcher/state/rainbowSuperTokenStore';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useTheme } from '@/theme/ThemeContext';
import { shallowEqual } from '@/worklets/comparisons';

export enum SectionId {
  PROFIT = 'profit',
  MARKET_STATS = 'marketStats',
  BRIDGE = 'bridge',
  CLAIM = 'claim',
  HISTORY = 'history',
  HOLDERS = 'holders',
  ABOUT = 'about',
  TOKEN_DETAILS = 'tokenDetails',
  DETAILS = 'details',
}

const DEFAULT_SECTIONS_STATE: Record<SectionId, boolean> = {
  [SectionId.PROFIT]: true,
  [SectionId.MARKET_STATS]: true,
  [SectionId.BRIDGE]: true,
  [SectionId.CLAIM]: true,
  [SectionId.HISTORY]: true,
  [SectionId.HOLDERS]: true,
  [SectionId.ABOUT]: true,
  [SectionId.TOKEN_DETAILS]: true,
  [SectionId.DETAILS]: true,
};

export interface AssetAccentColors {
  opacity100: string;
  opacity56: string;
  opacity24: string;
  opacity12: string;
  opacity10: string;
  opacity6: string;
  opacity4: string;
  opacity3: string;
  opacity2: string;
  opacity1: string;
  color: string;
  textOnAccent: string;
  background: string;
  border: string;
  borderSecondary: string;
  surface: string;
  surfaceSecondary: string;
}
// We can receive a variety of assets as param depending on where we navigated from
export type ExpandedSheetParamAsset = ParsedAddressAsset | FormattedExternalAsset | EnrichedExchangeAsset | Token;

export type BasicAsset = Pick<
  Token,
  'decimals' | 'iconUrl' | 'name' | 'networks' | 'symbol' | 'colors' | 'price' | 'transferable' | 'creationDate'
> & {
  address: string;
  chainId: ChainId;
  uniqueId: UniqueId;
  network: string;
  isNativeAsset: boolean;
};

export type ExpandedSheetAsset = BasicAsset | (BasicAsset & FormattedExternalAsset);

type ExpandedAssetSheetContextType = {
  accentColors: AssetAccentColors;
  basicAsset: ExpandedSheetAsset;
  accountAsset: ParsedAddressAsset | undefined;
  assetMetadata: TokenMetadata | null | undefined;
  assetClassification: AssetClassification | undefined;
  /**
   * The name and icon the sheet shows instead of the token's own, and its label: the token metadata's classification,
   * or, until it arrives or if it fails, the stock already known from the wallet's balances, so a held stock doesn't change on load
   */
  displayClassification: Pick<AssetClassification, 'header' | 'label'> | undefined;
  expandedSections: SharedValue<Record<SectionId, boolean>>;
  hideClaimSection: boolean;
  isOwnedAsset: boolean;
  isLoadingMetadata: boolean;
  isRainbowToken: boolean;
};

type ExpandedAssetSheetContextProviderProps = {
  asset: ExpandedSheetParamAsset;
  address: string;
  chainId: ChainId;
  children: React.ReactNode;
  hideClaimSection: boolean;
};

const ExpandedAssetSheetContext = createContext<ExpandedAssetSheetContextType | undefined>(undefined);

export function useExpandedAssetSheetContext() {
  const context = useContext(ExpandedAssetSheetContext);
  if (context === undefined) {
    throw new Error('useExpandedAssetSheetContext must be used within an ExpandedAssetSheetContextProvider');
  }
  return context;
}

export function ExpandedAssetSheetContextProvider({
  asset,
  address,
  chainId,
  children,
  hideClaimSection = false,
}: ExpandedAssetSheetContextProviderProps) {
  const nativeCurrency = userAssetsStoreManager(state => state.currency);
  const { isDarkMode } = useColorMode();
  const { colors } = useTheme();

  const expandedSections = useSharedValue<Record<SectionId, boolean>>(DEFAULT_SECTIONS_STATE);
  const assetUniqueId = getUniqueId(address, chainId);
  const evmAccountAsset = useAccountAsset(assetUniqueId, nativeCurrency);
  const isSolana = chainId === SOLANA_CHAIN_ID;
  const solanaBalance = useSolanaWalletBalances(state => (isSolana ? selectSolanaBalance(state, assetUniqueId) : undefined), shallowEqual);
  const accountAsset = useMemo(
    () => (isSolana ? solanaBalance && solanaSheetAsset(solanaBalance, nativeCurrency) : evmAccountAsset),
    [evmAccountAsset, isSolana, nativeCurrency, solanaBalance]
  );
  const isOwnedAsset = !!accountAsset;

  // The asset is fetched regardless of the information in param so that we do not have to be concerned with the staleness of the data or missing fields
  const { data: externalAsset } = useExternalToken(
    {
      address,
      chainId,
      currency: nativeCurrency,
    },
    {
      // We're okay with initially showing stale data
      keepPreviousData: !isSolana,
      // We always want to know the latest price
      staleTime: time.zero,
      // Refetch at the same interval as the chart data
      refetchInterval: time.seconds(30),
    }
  );

  // This is constructed so that rendering is not delayed by the external asset fetch
  const basicAsset = useMemo(() => {
    const chainName = isSolana ? 'solana' : useBackendNetworksStore.getState().getChainsName()[chainId];
    const assetColors = 'color' in asset && asset.color ? { primary: asset.color } : asset.colors;

    const base: BasicAsset = {
      chainId,
      address,
      uniqueId: assetUniqueId,
      network: chainName,
      name: asset.name,
      symbol: asset.symbol,
      decimals: asset.decimals,
      iconUrl: 'iconUrl' in asset ? asset.iconUrl : 'icon_url' in asset ? asset.icon_url : '',
      isNativeAsset: isSolana ? address === 'So11111111111111111111111111111111111111111' : isNativeAsset(address, chainId),
      colors: assetColors ?? { primary: colors.blueGreyDark },
      transferable: 'transferable' in asset ? asset.transferable : true,
      networks: 'networks' in asset ? asset.networks : {},
      price: {
        relativeChange24h: null,
        value: null,
      },
      creationDate: 'creationDate' in asset ? asset.creationDate : null,
    };

    const pricedAsset = isSolana ? accountAsset : asset;
    if (pricedAsset && 'price' in pricedAsset && pricedAsset.price && typeof pricedAsset.price === 'object') {
      if ('relativeChange24h' in pricedAsset.price) {
        base.price.relativeChange24h = pricedAsset.price.relativeChange24h ?? null;
      }
      if ('relative_change_24h' in pricedAsset.price) {
        base.price.relativeChange24h = pricedAsset.price.relative_change_24h ?? null;
      }
      if ('value' in pricedAsset.price) {
        base.price.value = pricedAsset.price.value ?? null;
      }
    }

    return base;
  }, [accountAsset, address, asset, assetUniqueId, chainId, colors, isSolana]);

  const rainbowSuperToken = useSuperTokenStore(state => state.getSuperToken(address, chainId));

  const fullAsset = useMemo(() => {
    const iconUrl = rainbowSuperToken?.imageUrl ?? basicAsset.iconUrl;
    if (externalAsset) {
      return {
        ...basicAsset,
        ...externalAsset,
        isNativeAsset: isSolana ? basicAsset.isNativeAsset : externalAsset.isNativeAsset,
        iconUrl: rainbowSuperToken?.imageUrl || externalAsset.icon_url || basicAsset.iconUrl,
        colors: {
          primary: rainbowSuperToken?.color || externalAsset.colors?.primary || basicAsset.colors.primary,
        },
      } satisfies ExpandedSheetAsset;
    }
    return {
      ...basicAsset,
      iconUrl,
    } satisfies ExpandedSheetAsset;
  }, [externalAsset, basicAsset, rainbowSuperToken, isSolana]);

  // @ts-expect-error: the field with a type difference is not used & irrelevant to the hook (price)
  const assetColor = useColorForAsset(fullAsset);

  const { data: metadata, isLoading: isLoadingMetadata } = useAdditionalAssetData({
    address,
    chainId,
    currency: nativeCurrency,
  });

  const superMetadata = useMemo(() => {
    if (rainbowSuperToken) {
      return {
        ...metadata,
        rainbow: metadata?.rainbow ?? true,
        icon_url: rainbowSuperToken.imageUrl,
        description: rainbowSuperToken.description,
        links: rainbowSuperToken.links || metadata?.links,
      };
    }
    return metadata;
  }, [rainbowSuperToken, metadata]);

  const isRainbowToken = superMetadata?.rainbow ?? false;

  const chainLabel = useBackendNetworksStore(state => state.getChainsLabel()[chainId]);
  const assetClassification = useMemo(
    () => getAssetClassification(superMetadata?.asset, { name: fullAsset.name, symbol: fullAsset.symbol, chainId, chainLabel }),
    [superMetadata?.asset, fullAsset.name, fullAsset.symbol, chainId, chainLabel]
  );

  const underlyingStock = accountAsset?.underlyingStock;
  const displayClassification = useMemo(
    () =>
      assetClassification ??
      (underlyingStock ? { header: underlyingStock, label: i18n.t(i18n.l.expanded_state.asset_type.stock_label) } : undefined),
    [assetClassification, underlyingStock]
  );

  const accentColors: AssetAccentColors = useMemo(() => {
    const background = isDarkMode
      ? chroma(
          chroma(assetColor)
            .rgb()
            .map(channel => Math.round(channel * (1 - 0.8) + 0 * 0.8))
        ).css()
      : colors.white;

    const { textColor } = extractColorValueForColors({
      colors: {
        primary: assetColor,
      },
    });

    return {
      opacity100: assetColor,
      opacity80: opacity(assetColor, 0.8),
      opacity56: opacity(assetColor, 0.56),
      opacity24: opacity(assetColor, 0.24),
      opacity12: opacity(assetColor, 0.12),
      opacity10: opacity(assetColor, 0.1),
      opacity6: opacity(assetColor, 0.06),
      opacity4: opacity(assetColor, 0.04),
      opacity3: opacity(assetColor, 0.03),
      opacity2: opacity(assetColor, 0.02),
      opacity1: opacity(assetColor, 0.01),
      color: assetColor,
      textOnAccent: textColor[isDarkMode ? 'dark' : 'light'],
      border: opacity(assetColor, 0.03),
      borderSecondary: opacity(assetColor, 0.02),
      surface: opacity(assetColor, 0.06),
      surfaceSecondary: opacity(assetColor, 0.03),
      background: background,
    };
  }, [assetColor, colors, isDarkMode]);

  return (
    <ExpandedAssetSheetContext.Provider
      value={{
        accentColors,
        basicAsset: fullAsset,
        accountAsset,
        assetMetadata: superMetadata,
        assetClassification,
        displayClassification,
        expandedSections,
        hideClaimSection,
        isOwnedAsset,
        isLoadingMetadata,
        isRainbowToken,
      }}
    >
      {children}
    </ExpandedAssetSheetContext.Provider>
  );
}
