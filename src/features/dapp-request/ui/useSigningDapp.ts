import { Platform } from 'react-native';

import { useQuery } from '@tanstack/react-query';

import { metadataClient } from '@/graphql';
import { DAppStatus } from '@/graphql/__generated__/metadata';

import { signingQueryContext } from './SigningQueryProvider';

type SigningDapp = { name: string; icon: string; verified: boolean };

/**
 * Resolves browser branding without delaying simulation. Only a verified listing
 * for the HTTPS origin of the sending frame can supply the badge.
 */
export function useSigningDapp(origin: string | undefined): SigningDapp | undefined {
  const query = useQuery({
    context: signingQueryContext,
    queryKey: ['signingDapp', origin],
    enabled: !!origin,
    queryFn: ({ signal }) => (origin ? fetchSigningDapp(origin, signal) : null),
  });

  return query.data ?? undefined;
}

async function fetchSigningDapp(origin: string, signal?: AbortSignal): Promise<SigningDapp | null> {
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
