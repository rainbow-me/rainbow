import type { NativeCurrencyKey } from '@/features/currency/types';
import { parseAssetNative } from '@/parsers/accounts';
import { useSuperTokenStore } from '@/screens/token-launcher/state/rainbowSuperTokenStore';
import { useUserAssetsStore } from '@/state/assets/userAssets';

import useAccountSettings from './useAccountSettings';

// this is meant to be used for assets contained in the current wallet
export default function useAccountAsset(uniqueId: string | undefined, nativeCurrency: NativeCurrencyKey | undefined = undefined) {
  const accountAsset = useUserAssetsStore(state => (uniqueId === undefined ? undefined : state.getLegacyUserAsset(uniqueId)));
  const rainbowSuperToken = useSuperTokenStore(state => state.getSuperToken(accountAsset?.address, accountAsset?.chainId));
  // this is temporary for FastBalanceCoinRow to make a tiny bit faster
  // we pass nativeCurrency only in that case
  // for all the other cases it will work as expected
  const nativeCurrencyToUse =
    // eslint-disable-next-line react-hooks/rules-of-hooks
    nativeCurrency ?? useAccountSettings().nativeCurrency;

  if (accountAsset) {
    let asset = accountAsset;
    // supplements data for tokens launched in rainbow while we wait for ingestion
    if (rainbowSuperToken) {
      asset = {
        ...accountAsset,
        icon_url: rainbowSuperToken.imageUrl,
        type: 'rainbow',
        color: rainbowSuperToken.color,
        colors: {
          primary: rainbowSuperToken.color || '',
        },
      };
    }
    return parseAssetNative(asset, nativeCurrencyToUse);
  }
}
