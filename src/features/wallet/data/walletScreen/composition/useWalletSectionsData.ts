import { createDerivedStore } from '@storesjs/stores';

import { createListData } from '@/components/asset-list/RecyclerAssetList2/core/createListData';
import { CellType, type CellTypes } from '@/components/asset-list/RecyclerAssetList2/core/ViewTypes';
import { IS_TEST } from '@/env';
import { useIsCashBalanceEnabled } from '@/features/cash-balance/hooks/useIsCashBalanceEnabled';
import { useNftsEnabled } from '@/features/nfts/data/nftsEnabledStore';
import { useWalletNftRows } from '@/features/nfts/data/walletNftRowsStore';

import { useEditTokensStore } from '../base/editStateStore';
import { useClaimablesSection } from '../sections/useClaimablesSection';
import { useHeaderSection } from '../sections/useHeaderSection';
import { usePerpsSection } from '../sections/usePerpsSection';
import { usePolymarketSection } from '../sections/usePolymarketSection';
import { usePositionsSection } from '../sections/usePositionsSection';
import { useRnbwFeatureCardSection } from '../sections/useRnbwFeatureCardSection';
import { useTokensSection } from '../sections/useTokensSection';

const CASH_BALANCE_SECTION: CellTypes[] = [{ type: CellType.CASH_BALANCE_HEADER, uid: 'cash-balance-header' }];
const EMPTY_ROWS: CellTypes[] = [];

const TOKENS_HEADER_SECTION: CellTypes[] = [
  { type: CellType.SPACER, uid: 'tokens-header-spacer-after', height: 10 },
  { type: CellType.TOKENS_HEADER, uid: 'tokens-header' },
];

export const useWalletSectionsData = createDerivedStore(
  $ => {
    // ========== Section Data ==========
    const headerSection = $(useHeaderSection, s => s);
    const featureCardSection = $(useRnbwFeatureCardSection, s => s);
    const cashBalanceEnabled = $(useIsCashBalanceEnabled, s => s);
    const perpsSection = $(usePerpsSection, s => s);
    const polymarketSection = $(usePolymarketSection, s => s);
    const tokensSection = $(useTokensSection, s => s);
    const claimablesSection = $(useClaimablesSection, s => s);
    const positionsSection = $(usePositionsSection, s => s);
    const nftsSection = $(useWalletNftRows, s => s);

    // ========== List State ==========
    const isCoinListEdited = $(useEditTokensStore, s => s.isCoinListEdited);
    const nftsEnabled = $(useNftsEnabled, s => s);

    const briefSectionsData = buildWalletSections({
      headerSection,
      featureCardSection,
      cashBalanceSection: cashBalanceEnabled && !IS_TEST ? CASH_BALANCE_SECTION : EMPTY_ROWS,
      perpsSection,
      polymarketSection,
      tokensSection,
      claimablesSection,
      positionsSection,
      nftsSection: isCoinListEdited ? EMPTY_ROWS : nftsSection,
    });

    return createListData(briefSectionsData, isCoinListEdited, nftsEnabled);
  },
  { lockDependencies: true }
);

function containsTokenContent(section: CellTypes[]): boolean {
  return section.some(row => row.type === CellType.COIN || row.type === CellType.COIN_DIVIDER || row.type === CellType.LOADING_ASSETS);
}

function buildWalletSections({
  headerSection,
  featureCardSection,
  cashBalanceSection,
  perpsSection,
  polymarketSection,
  tokensSection,
  claimablesSection,
  positionsSection,
  nftsSection,
}: {
  headerSection: CellTypes[];
  featureCardSection: CellTypes[];
  cashBalanceSection: CellTypes[];
  perpsSection: ReturnType<typeof usePerpsSection.getState>;
  polymarketSection: ReturnType<typeof usePolymarketSection.getState>;
  tokensSection: CellTypes[];
  claimablesSection: CellTypes[];
  positionsSection: CellTypes[];
  nftsSection: CellTypes[];
}): CellTypes[] {
  const sections = [headerSection, featureCardSection, cashBalanceSection];

  if (perpsSection.hasContent) {
    sections.push(perpsSection.section);
    if (polymarketSection.hasContent) sections.push(polymarketSection.section);
    if (containsTokenContent(tokensSection)) sections.push(TOKENS_HEADER_SECTION);
    sections.push(tokensSection);
    if (!polymarketSection.hasContent) sections.push(polymarketSection.section);
  } else {
    sections.push(tokensSection, perpsSection.section, polymarketSection.section);
  }

  sections.push(claimablesSection, positionsSection, nftsSection);

  let rowCount = 0;
  for (const section of sections) rowCount += section.length;

  const rows = new Array<CellTypes>(rowCount);
  let index = 0;
  for (const section of sections) {
    for (const row of section) {
      rows[index] = row;
      index += 1;
    }
  }
  return rows;
}
