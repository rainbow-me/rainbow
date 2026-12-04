import { useMemo } from 'react';

import { useQuery } from '@tanstack/react-query';
import BigNumber from 'bignumber.js';

import type { ParsedAddressAsset } from '@/entities/tokens';
import type { GasFee, LegacyGasFee } from '@/features/gas/types/gas';
import type { ChainId } from '@/features/network/types/backendNetworks';
import { getProvider } from '@/handlers/web3';
import ethereumUtils from '@/utils/ethereumUtils';

import { signingQueryContext } from './SigningQueryProvider';

type BalanceRequest = {
  previewId: string;
  address: string;
  chainId: ChainId;
  isMessage: boolean;
  fee?: GasFee | LegacyGasFee;
  value?: string;
};

type SigningBalance = {
  asset?: ParsedAddressAsset;
  sufficient?: boolean;
  retry?: () => void;
};

/**
 * Checks the signing account, which may differ from the selected wallet.
 * An unknown balance or fee is not a shortfall. Messages need neither.
 */
export function useSigningBalance({ previewId, address, chainId, isMessage, fee, value }: BalanceRequest): SigningBalance {
  const {
    data: rawBalance,
    isError,
    refetch,
  } = useQuery({
    context: signingQueryContext,
    queryKey: ['signingBalance', previewId],
    enabled: !isMessage,
    queryFn: async () => (await getProvider({ chainId }).getBalance(address)).toString(),
  });

  const feeAmount = fee && ('maxFee' in fee ? fee.maxFee : fee.estimatedFee)?.value?.amount;

  return useMemo(() => {
    if (isMessage) return { sufficient: true };

    const asset =
      rawBalance === undefined
        ? ethereumUtils.getNetworkNativeAsset({ chainId, address })
        : ethereumUtils.getNativeAssetWithBalance({ chainId, address, rawBalance });

    if (isError) return { asset, retry: () => void refetch() };
    if (rawBalance === undefined || feeAmount == null) return { asset };

    return { asset, sufficient: new BigNumber(value ?? 0).plus(feeAmount).lte(rawBalance) };
  }, [address, chainId, feeAmount, isError, isMessage, rawBalance, refetch, value]);
}
