import React, { memo } from 'react';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentColorProvider, Box, ColorModeProvider, useColorMode } from '@/design-system';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

import { useExpandedAssetSheetContext } from '../context/ExpandedAssetSheetContext';
import {
  AboutPlacement,
  AboutSection,
  BalanceSection,
  ChartSection,
  ClaimSection,
  DetailsSection,
  HistorySection,
  MarketStatsSection,
} from './sections';
import { CompanyDescriptionSection } from './sections/CompanyDescriptionSection';
import { NameAndLogoSection } from './sections/NameAndLogoSection';
import { PerpSection } from './sections/PerpSection';
import { TokenDetailsSection } from './sections/TokenDetailsSection';
import { TopHoldersSection } from './sections/TopHoldersSection';
import { SHEET_FOOTER_HEIGHT } from './SheetFooter';

export const SheetContent = memo(function SheetContent({ accentColor }: { accentColor: string }) {
  const { colorMode } = useColorMode();
  const { basicAsset } = useExpandedAssetSheetContext();
  const isSolana = basicAsset.chainId === SOLANA_CHAIN_ID;
  const safeAreaInsets = useSafeAreaInsets();

  return (
    <AccentColorProvider color={accentColor}>
      <ColorModeProvider value={colorMode}>
        <Box
          height="full"
          width="full"
          paddingTop={{ custom: 96 }}
          paddingBottom={{ custom: (isSolana ? 24 : SHEET_FOOTER_HEIGHT) + safeAreaInsets.bottom }}
          paddingHorizontal="24px"
        >
          <Box gap={32}>
            <Box gap={20}>
              <NameAndLogoSection />
              <ChartSection />
            </Box>
            <Box gap={28}>
              <BalanceSection />
              {!isSolana && <ClaimSection />}
              <TokenDetailsSection />
              <CompanyDescriptionSection />
              <AboutSection placement={AboutPlacement.AFTER_CLAIM} />
              <PerpSection />
              <MarketStatsSection />
              <TopHoldersSection />
              {/* BACKLOGGED */}
              {/* {isOwnedAsset && (
              <CollapsibleSection content={<BridgeSection />} icon="􁾫" id={SectionId.BRIDGE} primaryText="Bridge" secondaryText={'to'} />
            )} */}
              {!isSolana && <HistorySection />}
              <AboutSection placement={AboutPlacement.AFTER_HISTORY} />
              <DetailsSection />
            </Box>
          </Box>
        </Box>
      </ColorModeProvider>
    </AccentColorProvider>
  );
});
