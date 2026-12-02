import { useMemo } from 'react';

import { hexDataLength, hexDataSlice } from '@ethersproject/bytes';
import { useQuery } from '@tanstack/react-query';

import { looksLikeAddress } from '@/features/address/core/address';
import type { ChainId } from '@/features/network/types/backendNetworks';
import { metadataClient } from '@/graphql';
import { VerificationStatus, type SigningContractDetailsQuery } from '@/graphql/__generated__/metadata';

import { signingQueryContext } from './SigningQueryProvider';

/** The recipient identified by the signing request, with its available contract metadata. */
export type SigningTarget = {
  address: string;
  type: 'to' | 'contract';
  name?: string;
  method?: string;
  sourceCodeStatus?: VerificationStatus;
  createdAt?: string;
};

/**
 * Resolves the recipient of a signing request. The address and four-byte selector
 * remain available if metadata is missing. Contract creation has no recipient.
 */
export function useSigningTarget(chainId: ChainId, to: unknown, calldata: unknown): SigningTarget | undefined {
  const selector = useMemo(() => getFunctionSelector(calldata), [calldata]);
  const variables =
    typeof to === 'string' && looksLikeAddress(to)
      ? { chainID: chainId, address: to, selector: selector ?? '', hasSelector: !!selector }
      : undefined;

  const { data } = useQuery({
    context: signingQueryContext,
    queryKey: ['signingTarget', variables],
    enabled: !!variables,
    queryFn: variables ? ({ signal }) => metadataClient.signingContractDetails(variables, { signal }) : undefined,
  });

  if (!variables) return undefined;

  const contract = data?.contract;
  return {
    address: variables.address,
    type: contract ? 'contract' : 'to',
    name: contract?.name,
    method: data?.contractFunction?.humanText || selector,
    sourceCodeStatus: contract ? sourceCodeStatus(contract) : undefined,
    createdAt: typeof contract?.created === 'string' ? contract.created : undefined,
  };
}

function getFunctionSelector(calldata: unknown): string | undefined {
  if (typeof calldata !== 'string' || (hexDataLength(calldata) ?? 0) < 4) return undefined;
  return hexDataSlice(calldata, 0, 4);
}

/**
 * ERC-20 verification in Rainbow metadata refers to token curation, not source code.
 */
function sourceCodeStatus(contract: NonNullable<SigningContractDetailsQuery['contract']>): VerificationStatus {
  if (contract.typeLabel.toLowerCase() === 'erc20' || contract.sourceCodeVerified == null) return VerificationStatus.Unknown;
  return contract.sourceCodeVerified ? VerificationStatus.Verified : VerificationStatus.Unverified;
}
