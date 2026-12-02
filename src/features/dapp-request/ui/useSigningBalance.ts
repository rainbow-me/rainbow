import { useMemo } from 'react';

import { useQuery } from '@tanstack/react-query';
import BigNumber from 'bignumber.js';

import type { ParsedAddressAsset } from '@/entities/tokens';
import type { GasFee, LegacyGasFee } from '@/features/gas/types/gas';
import type { ChainId } from '@/features/network/types/backendNetworks';
import { fromWei } from '@/helpers/utilities';
import ethereumUtils from '@/utils/ethereumUtils';

import { signingQueryContext } from './SigningQueryProvider';

type BalanceRequest = {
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
export function useSigningBalance({ address, chainId, isMessage, fee, value }: BalanceRequest): SigningBalance {
  const {
    data: asset,
    isError,
    refetch,
  } = useQuery({
    context: signingQueryContext,
    queryKey: ['signingBalance', chainId, address],
    enabled: !isMessage,
    initialData: () => (isMessage ? undefined : ethereumUtils.getNetworkNativeAsset({ chainId, address })),
    staleTime: 0,
    queryFn: async () => {
      const asset = await ethereumUtils.getNativeAssetForNetwork({ chainId, address });
      if (asset?.balance?.amount == null) throw new Error('Signing balance unavailable');
      return asset;
    },
  });

  const balance = asset?.balance?.amount;
  const feeAmount = fee && ('maxFee' in fee ? fee.maxFee : fee.estimatedFee)?.value?.amount;
  const sufficient = useMemo(() => {
    if (isMessage) return true;
    if (balance == null || feeAmount == null) return undefined;

    return new BigNumber(fromWei(value ?? 0)).plus(fromWei(feeAmount)).lte(balance);
  }, [balance, feeAmount, isMessage, value]);

  return { asset, sufficient, retry: !isMessage && isError && balance == null ? () => void refetch() : undefined };
}
