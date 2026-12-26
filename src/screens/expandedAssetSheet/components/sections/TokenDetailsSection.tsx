import React, { memo, useCallback, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import FastImage from 'react-native-fast-image';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Box } from '@/design-system';
import { ChainImage } from '@/features/network/components/ChainImage';
import * as i18n from '@/languages';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { AssetInfoItem } from '@/screens/expandedAssetSheet/components/sections/marketSection/AssetInfoList';
import { SheetSeparator } from '@/screens/expandedAssetSheet/components/shared/Separator';
import { useLaunchpadIcons } from '@/screens/expandedAssetSheet/hooks/useLaunchpadIcons';
import {
  type AssetClassification,
  type InfoTextPart,
  type TokenDetailsRowIcon,
} from '@/screens/expandedAssetSheet/utils/assetClassification';

import { SectionId, useExpandedAssetSheetContext } from '../../context/ExpandedAssetSheetContext';
import { CollapsibleSection } from '../shared/CollapsibleSection';

const LAYOUT_ANIMATION = FadeIn.duration(160);

const VALUE_LOGO_SIZE = 16;
const VALUE_LOGO_RADIUS = 5;

/** The border is drawn over the logo so logos as dark as the row keep an edge */
function ValueLogo({ url }: { url: string }) {
  return (
    <View style={styles.valueLogo}>
      <FastImage source={{ uri: url }} style={StyleSheet.absoluteFill} />
      <View style={styles.valueLogoBorder} />
    </View>
  );
}

const styles = StyleSheet.create({
  valueLogo: { borderRadius: VALUE_LOGO_RADIUS, height: VALUE_LOGO_SIZE, overflow: 'hidden', width: VALUE_LOGO_SIZE },
  valueLogoBorder: {
    ...StyleSheet.absoluteFillObject,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: VALUE_LOGO_RADIUS,
    borderWidth: 2 / 3,
  },
});

function renderValueIcon(icon: TokenDetailsRowIcon | undefined) {
  if (!icon) return undefined;
  if (icon.type === 'chain') return <ChainImage chainId={icon.chainId} position="relative" size={VALUE_LOGO_SIZE} />;
  return <ValueLogo url={icon.url} />;
}

type LaunchpadRow = { key: string; title: string; value: string; icon: string; valueIcon: ReactNode };

function launchpadIcon(url: string | undefined) {
  return url ? <ValueLogo url={url} /> : undefined;
}

const TokenDetailsContent = memo(function TokenDetailsContent({ classification }: { classification: AssetClassification }) {
  const { accentColors, assetMetadata, basicAsset } = useExpandedAssetSheetContext();
  const { rows, infoText } = classification;
  const launchpad = assetMetadata?.launchpad?.launchpad;
  const { protocolIconUrl, platformIconUrl } = useLaunchpadIcons(launchpad);
  const launchpadRows = (
    [
      launchpad?.name
        ? {
            key: 'protocol',
            title: i18n.t(i18n.l.expanded_state.sections.about.protocol),
            value: launchpad.name,
            icon: '􀐞',
            valueIcon: launchpadIcon(protocolIconUrl),
          }
        : undefined,
      launchpad?.platform
        ? {
            key: 'created_via',
            title: i18n.t(i18n.l.expanded_state.sections.about.created_via),
            value: launchpad.platform,
            icon: '􁝸',
            valueIcon: launchpadIcon(platformIconUrl),
          }
        : undefined,
    ] satisfies (LaunchpadRow | undefined)[]
  ).filter(row => !!row);
  const rowCount = rows.length + launchpadRows.length;

  const openAssetTypeInfo = useCallback(
    (title: string, infoText: InfoTextPart[]) =>
      Navigation.handleAction(Routes.ASSET_TYPE_INFO_SHEET, {
        title,
        infoText,
        tokenName: basicAsset.name,
        icon: { type: 'token', iconUrl: basicAsset.iconUrl ?? undefined, symbol: basicAsset.symbol, chainId: basicAsset.chainId },
        accentColor: accentColors.color,
      }),
    [accentColors.color, basicAsset.chainId, basicAsset.iconUrl, basicAsset.name, basicAsset.symbol]
  );

  const { header } = classification;
  const openUnderlyingAsset = useMemo(
    () =>
      header
        ? () =>
            Navigation.handleAction(Routes.UNDERLYING_ASSET_SHEET, {
              address: basicAsset.address,
              chainId: basicAsset.chainId,
              name: header.name,
              iconUrl: header.iconUrl,
              accentColor: accentColors.color,
              viewing: { type: 'token' },
            })
        : undefined,
    [accentColors.color, basicAsset.address, basicAsset.chainId, header]
  );

  return (
    <Box gap={4} marginBottom={rowCount % 2 === 1 ? '-12px' : undefined}>
      {rows.map((row, index) => (
        <AssetInfoItem
          key={row.key}
          accentColor={accentColors.color}
          title={row.title}
          value={row.value}
          icon={row.icon}
          valueIcon={renderValueIcon(row.valueIcon)}
          info={
            row.key === 'asset_type' && infoText
              ? {
                  onPress: () => openAssetTypeInfo(row.value, infoText),
                  accessibilityLabel: i18n.t(i18n.l.expanded_state.sections.token_details.about_asset_type, { assetType: row.value }),
                }
              : undefined
          }
          onValuePress={row.key === 'underlying_asset' ? openUnderlyingAsset : undefined}
          highlighted={index % 2 === 0}
          truncateValue
        />
      ))}
      {launchpadRows.map((row, index) => (
        <AssetInfoItem
          key={row.key}
          accentColor={accentColors.color}
          title={row.title}
          value={row.value}
          icon={row.icon}
          valueIcon={row.valueIcon}
          highlighted={(rows.length + index) % 2 === 0}
          truncateValue
        />
      ))}
    </Box>
  );
});

export const TokenDetailsSection = memo(function TokenDetailsSection() {
  const { assetClassification } = useExpandedAssetSheetContext();

  if (!assetClassification) return null;

  return (
    <Box as={Animated.View} layout={LAYOUT_ANIMATION} gap={28}>
      <CollapsibleSection
        content={<TokenDetailsContent classification={assetClassification} />}
        icon="􁜾"
        id={SectionId.TOKEN_DETAILS}
        primaryText={i18n.t(i18n.l.expanded_state.sections.token_details.title)}
      />
      <SheetSeparator />
    </Box>
  );
});
