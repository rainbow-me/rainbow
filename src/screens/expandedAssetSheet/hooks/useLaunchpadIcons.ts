import { useRemoteConfig } from '@/features/config/stores/remoteConfig';
import { getSizedImageUrl } from '@/handlers/imgix';
import { type TokenMetadata } from '@/hooks/useAdditionalAssetData';

type Launchpad = NonNullable<TokenMetadata['launchpad']>['launchpad'];

const LAUNCHPAD_ICON_SIZE = 16;

/** The network sandbox blocks this host, so its icons only load through the image service */
const BLOCKED_ICON_ORIGIN = 'https://crypto-exchange-logos-production.s3.us-west-2.amazonaws.com/';

function getLaunchpadIconUrl(url: string | undefined): string | undefined {
  if (url?.startsWith(BLOCKED_ICON_ORIGIN)) return getSizedImageUrl(url, LAUNCHPAD_ICON_SIZE);
  return url || undefined;
}

export function useLaunchpadIcons(launchpad: Launchpad | null | undefined) {
  // Signed URLs read this flag without subscribing to it, so an open sheet would keep the old image host
  useRemoteConfig('image_cdn_enabled');

  return {
    protocolIconUrl: getLaunchpadIconUrl(launchpad?.protocolIconURL),
    platformIconUrl: getLaunchpadIconUrl(launchpad?.platformIconURL),
  };
}
