import { Platform } from 'react-native';

import { useQuery } from '@tanstack/react-query';

import { fetchDappMetadata } from '@/features/dapp/resources/dapp';
import { metadataClient } from '@/graphql';
import { DAppStatus } from '@/graphql/__generated__/metadata';

import { RequestSource } from '../types';
import { signingQueryContext } from './SigningQueryProvider';

type SigningDapp = { name: string; icon?: string; verified: boolean };

/**
 * Looks up the dapp without delaying the sheet. A WalletConnect peer URL
 * supplies branding, never proof of the sending browser origin.
 */
export function useSigningDapp(source: RequestSource, url: string): SigningDapp | undefined {
  const query = useQuery({
    context: signingQueryContext,
    queryKey: ['signingDapp', source, url],
    enabled: !!url && source !== RequestSource.MOBILE_WALLET_PROTOCOL,
    queryFn: async ({ signal }) => {
      if (source === RequestSource.BROWSER) return fetchBrowserDapp(url, signal);

      const metadata = await fetchDappMetadata({ url, status: false }, signal);
      return { name: metadata.appName, icon: metadata.appLogo, verified: false };
    },
  });

  return query.data ?? undefined;
}

async function fetchBrowserDapp(origin: string, signal?: AbortSignal): Promise<SigningDapp | null> {
  const { dApp } = await metadataClient.getdApp({ url: origin, shortName: '', status: true }, { signal });
  if (!dApp) return null;

  // Android's legacy WebView bridge reports the top-level URL rather than the sender frame.
  const verified = Platform.OS === 'ios' && !!dApp.name && dApp.status === DAppStatus.Verified && matchesHttpsOrigin(dApp.url, origin);
  return { name: dApp.name, icon: dApp.iconURL, verified };
}

function matchesHttpsOrigin(listedUrl: string, origin: string): boolean {
  try {
    const listed = new URL(listedUrl);
    return listed.protocol === 'https:' && listed.origin === origin;
  } catch {
    return false;
  }
}
