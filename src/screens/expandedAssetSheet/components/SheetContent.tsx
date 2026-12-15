import React, { memo } from 'react';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentColorProvider, Box, ColorModeProvider, useColorMode } from '@/design-system';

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
import { NameAndLogoSection } from './sections/NameAndLogoSection';
import { PerpSection } from './sections/PerpSection';
import { TokenDetailsSection } from './sections/TokenDetailsSection';
import { TopHoldersSection } from './sections/TopHoldersSection';
import { SHEET_FOOTER_HEIGHT } from './SheetFooter';

export const SheetContent = memo(function SheetContent({ accentColor }: { accentColor: string }) {
  const { colorMode } = useColorMode();
  const safeAreaInsets = useSafeAreaInsets();

  return (
    <AccentColorProvider color={accentColor}>
      <ColorModeProvider value={colorMode}>
        <Box
          height="full"
          width="full"
          paddingTop={{ custom: 96 }}
          paddingBottom={{ custom: SHEET_FOOTER_HEIGHT + safeAreaInsets.bottom }}
          paddingHorizontal="24px"
        >
          <Box gap={32}>
            <Box gap={20}>
              <NameAndLogoSection />
              <ChartSection />
            </Box>
            <Box gap={28}>
              <BalanceSection />
              <ClaimSection />
              <TokenDetailsSection />
              <AboutSection placement={AboutPlacement.AFTER_CLAIM} />
              {/* Same slot whether or not the wallet holds the token: right after the token's own details, above market stats */}
              <PerpSection />
              <MarketStatsSection />
              <TopHoldersSection />
              {/* BACKLOGGED */}
              {/* {isOwnedAsset && (
              <CollapsibleSection content={<BridgeSection />} icon="􁾫" id={SectionId.BRIDGE} primaryText="Bridge" secondaryText={'to'} />
            )} */}
              <HistorySection />
              <AboutSection placement={AboutPlacement.AFTER_HISTORY} />
              <DetailsSection />
            </Box>
          </Box>
        </Box>
      </ColorModeProvider>
    </AccentColorProvider>
  );
});
