import { useEffect } from 'react';
import { InteractionManager } from 'react-native';

import { analytics } from '@/analytics';
import type useGas from '@/features/gas/hooks/useGas';
import { type ChainId } from '@/features/network/types/backendNetworks';

import { type RequestSource } from '../types';

type TransactionSetupParams = {
  chainId: ChainId;
  startPollingGasFees: ReturnType<typeof useGas>['startPollingGasFees'];
  stopPollingGasFees: ReturnType<typeof useGas>['stopPollingGasFees'];
  isMessageRequest: boolean;
  source: RequestSource;
};

export const useTransactionSetup = ({
  chainId,
  startPollingGasFees,
  stopPollingGasFees,
  isMessageRequest,
  source,
}: TransactionSetupParams) => {
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      if (chainId) {
        if (!isMessageRequest) {
          startPollingGasFees(chainId);
        }
        analytics.track(analytics.event.txRequestShownSheet, { source });
      }
    });

    return () => {
      task.cancel();
      if (!isMessageRequest) {
        stopPollingGasFees();
      }
    };
  }, [isMessageRequest, chainId, source, startPollingGasFees, stopPollingGasFees]);
};
