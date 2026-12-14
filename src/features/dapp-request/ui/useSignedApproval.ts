import { useMemo } from 'react';

import { useQueries, type QueriesOptions } from '@tanstack/react-query';

import { getPermit2Limit, verifyPermit2 } from '@/features/simulation/permit2';
import { withSimulationRpc } from '@/features/simulation/rpc';
import { displaySymbol } from '@/features/simulation/tokenDisplay';
import type { Permit2AllowanceEffect } from '@/features/simulation/types';
import { metadataClient } from '@/graphql';
import type { SigningTokenQuery } from '@/graphql/__generated__/metadata';

import { readPermit2Approval, type Permit2Approval } from '../data/permit2Approval';
import { isSignTypedData } from '../utils/requestMethods';
import type { SigningMessage } from './signingPreviewQueries';
import { signingQueryContext } from './SigningQueryProvider';

type SignedApproval = { effect: Permit2AllowanceEffect; icon?: string | null };

type ApprovalQueries = [] | [{ queryFnData: Permit2Approval | null }, { queryFnData: SigningTokenQuery }];

/**
 * Verifies the deployment in parallel with the token lookup. Without token
 * metadata the cap stays in base units; without proof it is not shown.
 */
export function useSignedApproval(request: SigningMessage): { approval?: SignedApproval; pending: boolean } {
  const queries = useMemo<QueriesOptions<ApprovalQueries>>(() => {
    if (!request.address || !isSignTypedData(request.method)) return [];

    const permit = readPermit2Approval(request.message, request.chainId);
    if (!permit) return [];

    const { chainId, rpcUrl } = request;
    const variables = { chainId, address: permit.details.token };

    return [
      {
        queryKey: ['signedApproval', request.previewId],
        queryFn: async ({ signal }) => {
          const verified = await withSimulationRpc(rpcUrl, signal, rpc => verifyPermit2(rpc, chainId));
          return verified ? permit : null;
        },
      },
      {
        queryKey: ['signingToken', variables],
        queryFn: ({ signal }) => metadataClient.signingToken(variables, { signal }),
      },
    ];
  }, [request]);

  const [verification, metadata] = useQueries<ApprovalQueries>({ context: signingQueryContext, queries });
  const permit = verification?.data;
  const pending = verification?.status === 'loading';
  const token = metadata?.data?.token;

  return useMemo(() => {
    if (!permit) return { pending };

    const { details, spender } = permit;
    const decimals = token && Number.isInteger(token.decimals) && token.decimals >= 0 && token.decimals <= 255 ? token.decimals : null;
    const asset = { kind: 'token', address: details.token, label: displaySymbol(token?.symbol ?? null, details.token) } as const;
    const permission = { via: 'permit2', asset, spender } as const;
    const effect: Permit2AllowanceEffect =
      details.amount === 0n
        ? { ...permission, action: 'revoke' }
        : { ...permission, action: 'approve', ...getPermit2Limit(details.amount, details.expiration, decimals) };

    return { approval: { effect, icon: token?.iconUrl }, pending: false };
  }, [pending, permit, token]);
}
