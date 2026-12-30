import { HYPERLIQUID_NAME } from '@/features/perps/utils/marketDeployers';
import * as i18n from '@/languages';
import { translateParts, type InfoTextPart } from '@/screens/expandedAssetSheet/utils/assetClassification';

/** The Perp info sheet's copy, or undefined when any of its values is missing */
export function getPerpInfoText({
  tokenName,
  underlying,
  maxLeverage,
}: {
  tokenName: string | undefined;
  underlying: string | undefined;
  maxLeverage: number;
}): InfoTextPart[] | undefined {
  return translateParts(i18n.l.expanded_state.asset_type.perp_info, {
    token: tokenName,
    underlying,
    max_leverage: Number.isFinite(maxLeverage) && maxLeverage > 0 ? `${maxLeverage}x` : undefined,
    venue: HYPERLIQUID_NAME,
  });
}
