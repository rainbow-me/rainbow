import React, { memo, useCallback, useMemo } from 'react';
import { Image } from 'react-native';

import FastImage from 'react-native-fast-image';

import { analytics } from '@/analytics';
import { GestureHandlerButton } from '@/components/buttons/GestureHandlerButton';
import { Box, Text, TextIcon, TextShadow, useBackgroundColor, useColorMode } from '@/design-system';
import { getHighContrastColor } from '@/design-system/color/getHighContrastColor';
import { opacity } from '@/design-system/utils/opacity';
import { formatUsd } from '@/features/currency/utils/formatUsd';
import { ChainId } from '@/features/network/types/backendNetworks';
import { HyperliquidLogo } from '@/features/perps/components/HyperliquidLogo';
import { HYPERLIQUID_COLORS, PERPS_BACKGROUND_DARK, PERPS_BACKGROUND_LIGHT } from '@/features/perps/constants';
import { usePerpsAccentColorContext } from '@/features/perps/context/PerpsAccentColorContext';
import { useHyperliquidDexStore } from '@/features/perps/stores/hyperliquidDexStore';
import { useHyperliquidMarketsStore } from '@/features/perps/stores/hyperliquidMarketsStore';
import { usePerpAnnotationsStore } from '@/features/perps/stores/perpAnnotationsStore';
import { usePerpMarketLinksStore } from '@/features/perps/stores/perpMarketLinksStore';
import { type PerpMarket } from '@/features/perps/types';
import { HYPERLIQUID_NAME, resolveMarketDeployer, type MarketDeployer } from '@/features/perps/utils/marketDeployers';
import { getPerpInfoText } from '@/features/perps/utils/perpInfoText';
import { ExpandableDescriptionCard } from '@/framework/ui/components/ExpandableDescriptionCard';
import { multiply } from '@/helpers/utilities';
import * as i18n from '@/languages';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useExternalToken } from '@/resources/assets/externalAssetsQuery';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { THICK_BORDER_WIDTH } from '@/styles/constants';
import { getSolidColorEquivalent } from '@/worklets/colors';

const ROW_BG = opacity(HYPERLIQUID_COLORS.green, 0.03);
const ROW_BORDER = opacity(HYPERLIQUID_COLORS.green, 0.02);

const BOX_BG_DARK = getSolidColorEquivalent({ background: PERPS_BACKGROUND_DARK, foreground: HYPERLIQUID_COLORS.green, opacity: 0.03 });
const BOX_BG_LIGHT = getSolidColorEquivalent({ background: PERPS_BACKGROUND_LIGHT, foreground: HYPERLIQUID_COLORS.green, opacity: 0.03 });

type StatRowProps = {
  icon: string;
  label: string;
  highlighted?: boolean;
  children: React.ReactNode;
};

const StatRow = memo(function StatRow({ icon, label, highlighted, children }: StatRowProps) {
  return (
    <Box
      flexDirection="row"
      alignItems="center"
      justifyContent="space-between"
      paddingLeft="10px"
      paddingRight="12px"
      height={{ custom: 36 }}
      borderRadius={14}
      borderWidth={THICK_BORDER_WIDTH}
      borderColor={{ custom: highlighted ? ROW_BORDER : 'transparent' }}
      style={highlighted ? { backgroundColor: ROW_BG } : undefined}
    >
      <Box flexDirection="row" alignItems="center" gap={12}>
        <TextIcon color="labelSecondary" height={10} size="icon 15px" width={20} weight="medium">
          {icon}
        </TextIcon>
        <Text color="labelSecondary" size="17pt" weight="semibold">
          {label}
        </Text>
      </Box>
      {children}
    </Box>
  );
});

const LOGO_SIZE = 16;

const LogoValue = memo(function LogoValue({ logo, name }: { logo: React.ReactNode; name: string }) {
  return (
    <Box flexDirection="row" alignItems="center" gap={6} flexShrink={1} paddingLeft="4px">
      {logo}
      <Box flexShrink={1}>
        <Text color="label" size="17pt" weight="medium" numberOfLines={1}>
          {name}
        </Text>
      </Box>
    </Box>
  );
});

function InfoIcon({ accentColor }: { accentColor: string }) {
  const { isDarkMode } = useColorMode();
  return (
    <Box paddingLeft="2px">
      <TextIcon
        color={{ custom: isDarkMode ? opacity(accentColor, 0.56) : accentColor }}
        containerSize={16}
        size="icon 13px"
        weight="semibold"
      >
        {'􀅴'}
      </TextIcon>
    </Box>
  );
}

/** A `LogoValue` that opens something, taking the accent like the token sheet's tappable values */
const PressableLogoValue = memo(function PressableLogoValue({
  accentColor,
  logo,
  name,
  onPress,
}: {
  accentColor: string;
  logo: React.ReactNode;
  name: string;
  onPress: () => void;
}) {
  return (
    // Android's ButtonPressAnimation is a native view that doesn't shrink, so a long name would overflow the row
    <GestureHandlerButton
      // Without a label the ⓘ glyph is read as part of the name
      accessibilityLabel={name}
      hitSlop={INFO_HIT_SLOP}
      onPressJS={onPress}
      scaleTo={0.9}
      style={{ flexShrink: 1 }}
    >
      <Box flexDirection="row" alignItems="center" gap={4} flexShrink={1}>
        <Box flexDirection="row" alignItems="center" gap={6} flexShrink={1} paddingLeft="4px">
          {logo}
          <Box flexShrink={1}>
            <TextShadow blur={12} shadowOpacity={0.24}>
              <Text color={{ custom: accentColor }} size="17pt" weight="medium" numberOfLines={1}>
                {name}
              </Text>
            </TextShadow>
          </Box>
        </Box>
        <InfoIcon accentColor={accentColor} />
      </Box>
    </GestureHandlerButton>
  );
});

function UnderlyingAssetLogo({ iconUrl }: { iconUrl: string }) {
  const placeholderColor = useBackgroundColor('fillSecondary');
  if (!iconUrl) return null;
  // The fill holds the icon's shape while the image loads
  return (
    <FastImage
      source={{ uri: iconUrl }}
      style={{ backgroundColor: placeholderColor, borderRadius: 5, height: LOGO_SIZE, width: LOGO_SIZE }}
    />
  );
}

function DeployerLogo({ deployer }: { deployer: MarketDeployer }) {
  if (deployer.kind === 'hyperliquid') return <HyperliquidLogo size={LOGO_SIZE} />;
  if (!deployer.logo) return null;
  return <Image source={deployer.logo} style={{ width: LOGO_SIZE, height: LOGO_SIZE, borderRadius: 5 }} />;
}

type DescriptionBoxProps = {
  description: string;
};

const DescriptionBox = memo(function DescriptionBox({ description }: DescriptionBoxProps) {
  const { isDarkMode } = useColorMode();
  const boxBg = isDarkMode ? BOX_BG_DARK : BOX_BG_LIGHT;

  const onReadMore = useCallback(() => {
    Navigation.handleAction(Routes.PERPS_ABOUT_SHEET);
  }, []);

  return (
    <ExpandableDescriptionCard
      backgroundColor={boxBg}
      borderColor={ROW_BORDER}
      borderWidth={THICK_BORDER_WIDTH}
      ctaColor={{ custom: HYPERLIQUID_COLORS.green }}
      ctaIcon="􀯻"
      ctaLabel={i18n.t(i18n.l.perps.about.read_more)}
      description={description}
      onPress={onReadMore}
      scaleTo={0.97}
    />
  );
});

const INFO_HIT_SLOP = 14;

const AssetTypeValue = memo(function AssetTypeValue({
  accentColor,
  onInfoPress,
}: {
  accentColor: string;
  onInfoPress: (() => void) | undefined;
}) {
  const assetType = i18n.t(i18n.l.perps.about.perp);
  if (!onInfoPress) {
    return (
      <Text color="label" size="17pt" weight="medium">
        {assetType}
      </Text>
    );
  }
  // The info sheet opens from the value and its ⓘ together, as on the token sheet
  return (
    <GestureHandlerButton
      accessibilityLabel={i18n.t(i18n.l.expanded_state.sections.token_details.about_asset_type, { assetType })}
      hitSlop={INFO_HIT_SLOP}
      onPressJS={onInfoPress}
      scaleTo={0.9}
    >
      <Box alignItems="center" flexDirection="row" gap={4}>
        <TextShadow blur={12} shadowOpacity={0.24}>
          <Text color={{ custom: accentColor }} size="17pt" weight="medium">
            {assetType}
          </Text>
        </TextShadow>
        <InfoIcon accentColor={accentColor} />
      </Box>
    </GestureHandlerButton>
  );
});

type AboutRow = { key: string; icon: string; label: string; value: React.ReactNode };

export const AboutSection = memo(function AboutSection({ market }: { market: PerpMarket }) {
  const description = usePerpAnnotationsStore(state => state.getAnnotation()?.description);
  const displayName = usePerpAnnotationsStore(state => state.getAnnotation()?.displayName);
  const underlyingAsset = usePerpMarketLinksStore(state => state.getLinks(market.symbol)?.underlyingAsset);
  const spotToken = usePerpMarketLinksStore(state => state.getLinks(market.symbol)?.spotToken);
  const { accentColors } = usePerpsAccentColorContext();
  const { isDarkMode } = useColorMode();
  const marketColor = useHyperliquidMarketsStore(state => getHighContrastColor(state.getColor(market.symbol), isDarkMode));
  const currency = userAssetsStoreManager(state => state.currency);
  // Same query as the Spot Trade card, so this is a cache hit
  const { data: spotTokenAsset } = useExternalToken({
    address: spotToken?.address ?? '',
    chainId: spotToken?.chainId ?? ChainId.mainnet,
    currency,
  });
  const spotTokenColor = getHighContrastColor(spotTokenAsset?.colors?.primary, isDarkMode);
  const volume = useMemo(() => formatUsd(market.volume['24h'], { useCompactNotation: true, decimals: 2 }), [market.volume]);
  const openInterest = useMemo(
    () => formatUsd(multiply(market.openInterest, market.price), { useCompactNotation: true, decimals: 2 }),
    [market.openInterest, market.price]
  );
  const funding = useMemo(() => `${multiply(market.fundingRate, 100)}%`, [market.fundingRate]);
  const hyperliquidDexName = useHyperliquidDexStore(state => state.getDex(market.dex)?.fullName);
  const deployer = useMemo(() => resolveMarketDeployer(market.dex, hyperliquidDexName), [market.dex, hyperliquidDexName]);

  const tokenName = displayName || market.baseSymbol;
  const perpInfoText = useMemo(
    () => getPerpInfoText({ tokenName, underlying: underlyingAsset?.name, maxLeverage: market.maxLeverage }),
    [market.maxLeverage, tokenName, underlyingAsset?.name]
  );
  const openPerpInfo = useMemo(() => {
    if (!perpInfoText) return undefined;
    return () =>
      Navigation.handleAction(Routes.ASSET_TYPE_INFO_SHEET, {
        title: i18n.t(i18n.l.perps.about.perp),
        infoText: perpInfoText,
        tokenName,
        icon: { type: 'perp', symbol: market.symbol },
        accentColor: marketColor ?? accentColors.opacity100,
      });
  }, [accentColors.opacity100, market.symbol, marketColor, perpInfoText, tokenName]);

  /** The spot token's color, as on its token sheet; a perp's market color can be a neutral gray */
  const underlyingAccentColor = spotTokenColor ?? marketColor ?? accentColors.opacity100;
  /** The Underlying Asset sheet looks its listings up by a token, so a perp without a spot token can't open it */
  const openUnderlyingAsset = useMemo(() => {
    if (!underlyingAsset || !spotToken) return undefined;
    return () => {
      analytics.track(analytics.event.perpUnderlyingAssetPressed, {
        market: market.symbol,
        underlyingAsset: underlyingAsset.name,
        spotTokenAddress: spotToken.address,
        spotTokenChainId: spotToken.chainId,
      });
      Navigation.handleAction(Routes.UNDERLYING_ASSET_SHEET, {
        address: spotToken.address,
        chainId: spotToken.chainId,
        name: underlyingAsset.name,
        iconUrl: underlyingAsset.iconUrl || undefined,
        accentColor: underlyingAccentColor,
        viewing: { type: 'perp', symbol: market.symbol },
      });
    };
  }, [market.symbol, spotToken, underlyingAccentColor, underlyingAsset]);

  const rows: AboutRow[] = [
    {
      key: 'asset_type',
      icon: '􀬎',
      label: i18n.t(i18n.l.perps.about.asset_type),
      value: <AssetTypeValue accentColor={accentColors.opacity100} onInfoPress={openPerpInfo} />,
    },
    ...(underlyingAsset
      ? [
          {
            key: 'underlying_asset',
            icon: '􀤨',
            label: i18n.t(i18n.l.perps.about.underlying_asset),
            value: openUnderlyingAsset ? (
              <PressableLogoValue
                accentColor={accentColors.opacity100}
                logo={<UnderlyingAssetLogo iconUrl={underlyingAsset.iconUrl} />}
                name={underlyingAsset.name}
                onPress={openUnderlyingAsset}
              />
            ) : (
              <LogoValue logo={<UnderlyingAssetLogo iconUrl={underlyingAsset.iconUrl} />} name={underlyingAsset.name} />
            ),
          },
        ]
      : []),
    {
      key: 'platform',
      icon: '􀐞',
      label: i18n.t(i18n.l.perps.about.platform),
      value: <LogoValue logo={<HyperliquidLogo size={LOGO_SIZE} />} name={HYPERLIQUID_NAME} />,
    },
    {
      key: 'market_deployer',
      icon: '􀉭',
      label: i18n.t(i18n.l.perps.about.market_deployer),
      value: <LogoValue logo={<DeployerLogo deployer={deployer} />} name={deployer.name} />,
    },
    { key: 'volume_24h', icon: '􀣉', label: i18n.t(i18n.l.perps.about.volume_24h), value: <StatValue value={volume} /> },
    { key: 'open_interest', icon: '􀘾', label: i18n.t(i18n.l.perps.about.open_interest), value: <StatValue value={openInterest} /> },
    { key: 'funding', icon: '􀓞', label: i18n.t(i18n.l.perps.about.funding), value: <StatValue value={funding} /> },
  ];

  return (
    <Box gap={16}>
      {description && <DescriptionBox description={description} />}
      <Box gap={4}>
        {rows.map((row, index) => (
          <StatRow key={row.key} icon={row.icon} label={row.label} highlighted={index % 2 === 0}>
            {row.value}
          </StatRow>
        ))}
      </Box>
    </Box>
  );
});

function StatValue({ value }: { value: string }) {
  return (
    <Text color="label" size="17pt" weight="medium">
      {value}
    </Text>
  );
}
