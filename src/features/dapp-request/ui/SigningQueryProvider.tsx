import React, { createContext, useState, type PropsWithChildren } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

export const signingQueryContext = createContext<QueryClient | undefined>(undefined);

function createSigningClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { cacheTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, retry: false } },
  });
}

/**
 * Keeps signing queries off the shared cache and its persistence subscription.
 * Other hooks in the sheet continue to use the application's default client.
 */
export function SigningQueryProvider({ children }: PropsWithChildren) {
  const [client] = useState(createSigningClient);

  return (
    <QueryClientProvider client={client} context={signingQueryContext}>
      {children}
    </QueryClientProvider>
  );
}
