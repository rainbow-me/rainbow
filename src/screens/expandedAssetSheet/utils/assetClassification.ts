import { type ChainId } from '@/features/network/types/backendNetworks';
import { AssetClass, type TokenAsset } from '@/graphql/__generated__/metadata';
import * as i18n from '@/languages';

export type AssetClassificationInput = Pick<TokenAsset, 'assetClass'> & {
  issuer?: { name: string; iconUrl: string } | null;
  underlyingAsset?: { name: string; ticker: string; iconUrl: string; description: string } | null;
};

type TokenInfo = {
  name: string;
  symbol: string;
  chainId: ChainId;
  chainLabel: string | undefined;
};

export type TokenDetailsRowIcon = { type: 'image'; url: string } | { type: 'chain'; chainId: ChainId };

export type TokenDetailsRow = {
  key: 'asset_type' | 'underlying_asset' | 'token_issuer' | 'onchain_ticker' | 'stock_ticker' | 'blockchain';
  title: string;
  value: string;
  icon: string;
  valueIcon?: TokenDetailsRowIcon;
};

export type InfoTextPart = { text: string; emphasized: boolean };

export type AssetClassification = {
  label: string;
  rows: TokenDetailsRow[];
  infoText: InfoTextPart[] | undefined;
  /** Shown in the sheet header instead of the token's own name and icon */
  header?: { name: string; iconUrl: string | undefined };
  companyDescription?: string;
};

const PLACEHOLDER = /%\{(\w+)\}/g;

/**
 * Translates `keypath` and splits it at its placeholders, so the filled-in values can be styled apart from the copy.
 * Returns undefined when any placeholder has no value.
 */
export function translateParts(keypath: string, values: Record<string, string | undefined>): InfoTextPart[] | undefined {
  if (Object.values(values).some(value => !value)) return undefined;

  const template = i18n.t(keypath, Object.fromEntries(Object.keys(values).map(name => [name, `%{${name}}`])));
  const parts: InfoTextPart[] = [];
  let cursor = 0;
  for (const match of template.matchAll(PLACEHOLDER)) {
    const value = values[match[1]];
    if (!value) return undefined;
    if (match.index > cursor) parts.push({ text: template.slice(cursor, match.index), emphasized: false });
    parts.push({ text: value, emphasized: true });
    cursor = match.index + match[0].length;
  }
  if (cursor < template.length) parts.push({ text: template.slice(cursor), emphasized: false });
  return parts;
}

/** "US Dollar" → "1 US dollar": the currency unit is a common noun, any qualifier before it keeps its case. */
function formatPeg(currencyName: string): string {
  const words = currencyName.split(' ');
  const unit = words[words.length - 1];
  if (/^[A-Z][a-z]+$/.test(unit)) words[words.length - 1] = unit.toLowerCase();
  return i18n.t(i18n.l.expanded_state.asset_type.peg, { currency: words.join(' ') });
}

function nonEmpty(value: string | null | undefined): string | undefined {
  return value || undefined;
}

function imageIcon(url: string | null | undefined): TokenDetailsRowIcon | undefined {
  return url ? { type: 'image', url } : undefined;
}

export function getAssetClassification(
  asset: AssetClassificationInput | null | undefined,
  token: TokenInfo
): AssetClassification | undefined {
  const issuerName = nonEmpty(asset?.issuer?.name);
  const underlyingName = nonEmpty(asset?.underlyingAsset?.name);
  const tokenName = nonEmpty(token.name);
  const issuerRow: TokenDetailsRow | undefined = issuerName
    ? {
        key: 'token_issuer',
        title: i18n.t(i18n.l.expanded_state.sections.token_details.token_issuer),
        value: issuerName,
        icon: '􀐞',
        valueIcon: imageIcon(asset?.issuer?.iconUrl),
      }
    : undefined;

  switch (asset?.assetClass) {
    case AssetClass.TokenizedEquity: {
      const symbol = nonEmpty(token.symbol);
      const ticker = nonEmpty(asset.underlyingAsset?.ticker);
      const rows: (TokenDetailsRow | undefined)[] = [
        {
          key: 'asset_type',
          title: i18n.t(i18n.l.expanded_state.sections.token_details.asset_type),
          value: i18n.t(i18n.l.expanded_state.asset_type.tokenized_stock),
          icon: '􀬎',
        },
        underlyingName
          ? {
              key: 'underlying_asset',
              title: i18n.t(i18n.l.expanded_state.sections.token_details.underlying_asset),
              value: underlyingName,
              icon: '􀤨',
              valueIcon: imageIcon(asset.underlyingAsset?.iconUrl),
            }
          : undefined,
        issuerRow,
        symbol
          ? { key: 'onchain_ticker', title: i18n.t(i18n.l.expanded_state.sections.token_details.onchain_ticker), value: symbol, icon: '􀉣' }
          : undefined,
        ticker
          ? { key: 'stock_ticker', title: i18n.t(i18n.l.expanded_state.sections.token_details.stock_ticker), value: ticker, icon: '􁎢' }
          : undefined,
        token.chainLabel
          ? {
              key: 'blockchain',
              title: i18n.t(i18n.l.expanded_state.sections.token_details.blockchain),
              value: token.chainLabel,
              icon: '􀤆',
              valueIcon: { type: 'chain', chainId: token.chainId },
            }
          : undefined,
      ];
      return {
        label: i18n.t(i18n.l.expanded_state.asset_type.stock_label),
        rows: rows.filter(row => !!row),
        infoText: translateParts(i18n.l.expanded_state.asset_type.tokenized_stock_info, {
          token: tokenName,
          underlying: underlyingName,
          issuer: issuerName,
          chain: token.chainLabel,
        }),
        header: underlyingName ? { name: underlyingName, iconUrl: nonEmpty(asset.underlyingAsset?.iconUrl) } : undefined,
        companyDescription: nonEmpty(asset.underlyingAsset?.description.trim()),
      };
    }
    case AssetClass.Stablecoin: {
      const rows: (TokenDetailsRow | undefined)[] = [
        {
          key: 'asset_type',
          title: i18n.t(i18n.l.expanded_state.sections.token_details.asset_type),
          value: i18n.t(i18n.l.expanded_state.asset_type.stablecoin),
          icon: '􀬎',
        },
        issuerRow,
      ];
      return {
        label: i18n.t(i18n.l.expanded_state.asset_type.stablecoin_label),
        rows: rows.filter(row => !!row),
        infoText: translateParts(i18n.l.expanded_state.asset_type.stablecoin_info, {
          token: tokenName,
          peg: underlyingName ? formatPeg(underlyingName) : undefined,
          issuer: issuerName,
        }),
      };
    }
    default:
      return undefined;
  }
}
