import React, { memo, useMemo } from 'react';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { Icon } from '@/components/icons';
import { Bleed, Box, IconContainer, Inline, Text, TextShadow } from '@/design-system';
import { formatUrl } from '@/features/dapp-browser/utils/browserUtils';
import * as i18n from '@/languages';
import formatURLForDisplay from '@/utils/formatURLForDisplay';
import { openInBrowser } from '@/utils/openInBrowser';

import { SectionId, useExpandedAssetSheetContext } from '../../context/ExpandedAssetSheetContext';
import { XIcon } from '../../icons/XIcon';
import { CollapsibleSection } from '../shared/CollapsibleSection';
import { Description } from '../shared/Description';
import { Row } from '../shared/Row';

interface RowItem {
  icon?: string;
  iconName?: string;
  title: string;
  url: string;
  value?: string;
  openInDappBrowser?: boolean;
}

interface RowButtonProps {
  highlighted?: boolean;
  icon?: string;
  iconName?: string;
  title: string;
  url: string;
  value?: string;
  openInDappBrowser?: boolean;
}

const RowButton = memo(function RowButton({ highlighted, icon, iconName, title, url, value, openInDappBrowser = false }: RowButtonProps) {
  const { accentColors } = useExpandedAssetSheetContext();

  return (
    <ButtonPressAnimation
      onPress={
        () => openInBrowser(url, openInDappBrowser) // open social links natively for system redirect
      }
      scaleTo={0.96}
    >
      <Row highlighted={highlighted}>
        <Box width="full" flexDirection="row" alignItems="center">
          <Inline space="12px" alignVertical="center">
            {icon && (
              <IconContainer height={10} width={20}>
                <TextShadow blur={12} shadowOpacity={0.24}>
                  <Text weight="medium" align="center" size="icon 15px" color="accent">
                    {icon}
                  </Text>
                </TextShadow>
              </IconContainer>
            )}
            {iconName === 'x' && (
              <IconContainer height={10} width={20}>
                <XIcon color={accentColors.color} />
              </IconContainer>
            )}
            {iconName === 'telegram' && (
              <IconContainer height={10} width={20}>
                <Bleed left="8px">
                  <Icon width={'23'} height={'15'} name="telegram" color={accentColors.color} />
                </Bleed>
              </IconContainer>
            )}
            {iconName === 'farcaster' && (
              <IconContainer height={10} width={20}>
                <Icon name="farcaster" color={accentColors.color} width={17} />
              </IconContainer>
            )}
            <TextShadow blur={12} shadowOpacity={0.24}>
              <Text weight="semibold" size="17pt" color="accent">
                {title}
              </Text>
            </TextShadow>
          </Inline>
          <Box flexDirection="row" gap={8} alignItems="center" style={{ flex: 1 }} justifyContent="flex-end">
            {value && (
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                weight="semibold"
                align="right"
                size="17pt"
                style={{ flex: 1 }}
                color={{ custom: accentColors.opacity56 }}
              >
                {value}
              </Text>
            )}
            <IconContainer height={9} width={16}>
              <TextShadow blur={12} shadowOpacity={0.24}>
                <Text align="center" color="accent" size="icon 13px" weight="bold">
                  {`􀄯`}
                </Text>
              </TextShadow>
            </IconContainer>
          </Box>
        </Box>
      </Row>
    </ButtonPressAnimation>
  );
});

export const DetailsContent = memo(function DetailsContent() {
  const { basicAsset: asset, assetMetadata: metadata, isRainbowToken } = useExpandedAssetSheetContext();

  const rowItems = useMemo(() => {
    const items: RowItem[] = [];

    const rainbowUrl = metadata?.links?.homepage?.url || metadata?.links?.rainbow?.url;
    if (isRainbowToken && rainbowUrl) {
      items.push({
        icon: '􀎞',
        title: i18n.t(i18n.l.expanded_state.asset.social.website),
        url: rainbowUrl,
        value: formatUrl(rainbowUrl, false, true, true),
      });
    } else if (metadata?.links?.homepage?.url) {
      items.push({
        icon: '􀎞',
        title: i18n.t(i18n.l.expanded_state.asset.social.website),
        url: metadata?.links?.homepage?.url,
        value: formatURLForDisplay(metadata?.links?.homepage?.url),
        openInDappBrowser: true, // could be a dapp
      });
    }

    if (metadata?.links?.twitter?.url) {
      items.push({
        iconName: 'x',
        title: i18n.t(i18n.l.expanded_state.asset.social.twitter),
        url: metadata.links.twitter.url,
        value: `@${metadata.links.twitter.url.split('/').pop()}`,
      });
    }

    if (metadata?.links?.farcaster?.url) {
      items.push({
        iconName: 'farcaster',
        title: i18n.t(i18n.l.expanded_state.asset.social.farcaster),
        url: metadata.links.farcaster.url,
        value: `@${metadata.links.farcaster.url.split('/').pop()}`,
      });
    }

    if (metadata?.links?.telegram?.url) {
      items.push({
        iconName: 'telegram',
        title: i18n.t(i18n.l.expanded_state.asset.social.telegram),
        url: metadata.links.telegram.url,
        value: formatURLForDisplay(metadata.links.telegram.url),
      });
    }

    if (metadata?.links?.other?.url) {
      items.push({
        icon: '􀆪',
        title: i18n.t(i18n.l.expanded_state.asset.social.other),
        url: metadata.links.other.url,
        value: formatURLForDisplay(metadata.links.other.url),
        openInDappBrowser: true, // could be dapp
      });
    }

    items.push({
      icon: '􀊫',
      title: i18n.t(i18n.l.expanded_state.asset.social.search_on_twitter),
      url: `https://x.com/search?q=$${asset.symbol}`,
    });

    return items;
  }, [asset.symbol, metadata?.links, isRainbowToken]);

  return (
    <Box gap={40}>
      <Box gap={4} marginBottom={rowItems.length % 2 === 0 ? '-12px' : undefined}>
        {rowItems.map((item, index) => (
          <RowButton
            key={`${item.title}-${index}`}
            highlighted={index % 2 === 0}
            icon={item.icon}
            iconName={item.iconName}
            title={item.title}
            url={item.url}
            value={item.value}
          />
        ))}
      </Box>
      {metadata?.description && (
        <Box gap={24}>
          <Text weight="bold" size="20pt" color="labelSecondary">
            {i18n.t(i18n.l.expanded_state.sections.about.what_is, { assetName: asset.name })}
          </Text>
          <Description text={metadata.description} />
        </Box>
      )}
    </Box>
  );
});

export const DetailsSection = memo(function DetailsSection() {
  const { assetClassification } = useExpandedAssetSheetContext();

  // Token Details takes this section's place for stablecoins and tokenized stocks
  if (assetClassification) return null;

  return (
    <CollapsibleSection
      content={<DetailsContent />}
      icon="􁜾"
      id={SectionId.DETAILS}
      primaryText={i18n.t(i18n.l.expanded_state.sections.details.title)}
    />
  );
});
