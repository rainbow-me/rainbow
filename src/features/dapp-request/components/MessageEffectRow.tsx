import React from 'react';

import { useQuery } from '@tanstack/react-query';

import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { TransactionAssetType, type SigningMessageAssetFragment } from '@/graphql/__generated__/metadataPOST';

import type { MessageEffect } from '../data/scanMessage';
import { getMessageRowContent } from '../ui/getSimulationRowContent';
import { signingTokenQuery } from '../ui/signingPreviewQueries';
import { SIMULATION_ICON_SIZE, SimulationEffectIcon } from '../ui/SimulationEffectIcon';
import { EffectRow } from '../ui/SimulationRow';

/**
 * Only looks up token artwork when the scanner did not supply it.
 */
export function MessageEffectRow({ effect, currency }: { effect: MessageEffect; currency: NativeCurrencyKey }) {
  const { asset } = effect;
  const nft = asset.type === TransactionAssetType.Nft;
  const icon = nft ? asset.iconURL && <SimulationEffectIcon url={asset.iconURL} /> : <TokenIcon asset={asset} />;
  return <EffectRow content={getMessageRowContent(effect, currency)} nft={nft} icon={icon} />;
}

function TokenIcon({ asset }: { asset: SigningMessageAssetFragment }) {
  const chainId = useBackendNetworksStore.getState().getChainsIdByName()[asset.network];
  const query = signingTokenQuery(chainId, asset.assetCode);
  const { data } = useQuery({ ...query, enabled: !asset.iconURL && query.enabled });

  return (
    <RainbowCoinIcon
      size={SIMULATION_ICON_SIZE}
      icon={asset.iconURL || data?.token?.iconUrl || undefined}
      chainId={chainId}
      symbol={data?.token?.symbol || asset.symbol}
      showBadge={false}
    />
  );
}
