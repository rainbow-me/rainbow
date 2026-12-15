import React, { memo } from 'react';

import Animated, { FadeIn } from 'react-native-reanimated';

import { Box } from '@/design-system';
import * as i18n from '@/languages';
import { SheetSeparator } from '@/screens/expandedAssetSheet/components/shared/Separator';

import { SectionId, useExpandedAssetSheetContext } from '../../context/ExpandedAssetSheetContext';
import { CollapsibleSection, LAYOUT_ANIMATION } from '../shared/CollapsibleSection';
import { Description } from '../shared/Description';

const ENTERING = FadeIn.duration(160);

export const CompanyDescriptionSection = memo(function CompanyDescriptionSection() {
  const { assetClassification } = useExpandedAssetSheetContext();
  const description = assetClassification?.companyDescription;

  if (!description) return null;

  return (
    <Box as={Animated.View} entering={ENTERING} layout={LAYOUT_ANIMATION} gap={28}>
      <CollapsibleSection
        // Remounts on a new description so its expanded state doesn't carry over
        content={<Description key={description} text={description} />}
        icon="􀅴"
        id={SectionId.COMPANY_DESCRIPTION}
        primaryText={i18n.t(i18n.l.expanded_state.sections.company_description.title)}
      />
      <SheetSeparator />
    </Box>
  );
});
