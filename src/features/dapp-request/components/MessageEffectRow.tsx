import React from 'react';

import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { convertAmountToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { TransactionAssetType } from '@/graphql/__generated__/metadataPOST';
import { convertRawAmountToBalance } from '@/helpers/utilities';
import * as i18n from '@/languages';
import { useExternalToken } from '@/resources/assets/externalAssetsQuery';

import { SIMULATION_ICON_SIZE, SimulationEffectIcon } from '../ui/SimulationEffectIcon';
import { EffectRow } from '../ui/SimulationRow';
import type { MessageEffect } from '../ui/useSimulation';

/**
 * Displays a typed-message scanner's raw quantities and fiat totals; they are not local engine deltas.
 */
export function MessageEffectRow({ effect, currency }: { effect: MessageEffect; currency: NativeCurrencyKey }) {
  const { asset, eventType, price } = effect;
  const chainId = useBackendNetworksStore.getState().getChainsIdByName()[asset.network];
  const nft = asset.type === TransactionAssetType.Nft;
  const { data: token } = useExternalToken({ address: nft ? '' : asset.assetCode, chainId, currency });
  const fiatValue = eventType !== 'approve' && price ? convertAmountToNativeDisplay(price, currency) : undefined;
  const icon = nft ? (
    asset.iconURL && <SimulationEffectIcon url={asset.iconURL} />
  ) : (
    <RainbowCoinIcon
      size={SIMULATION_ICON_SIZE}
      icon={token?.icon_url}
      chainId={chainId}
      symbol={token?.symbol || ''}
      color={token?.colors?.primary || token?.colors?.fallback || undefined}
      showBadge={false}
    />
  );

  return <EffectRow content={{ type: eventType, label: formatMessageAmount(effect), fiatValue }} nft={nft} icon={icon} />;
}

function formatMessageAmount({ amount, asset }: MessageEffect): string {
  if (amount === 'UNLIMITED') return `${i18n.t(i18n.l.walletconnect.simulation.simulation_card.event_row.unlimited)} ${asset.symbol}`;

  const name =
    asset.type === TransactionAssetType.Nft
      ? asset.name || asset.symbol || (Number(amount) > 1 ? 'NFTs' : 'NFT')
      : asset.symbol || asset.name;
  if (asset.decimals === 0) return name ? `${amount} ${name}` : amount;
  return convertRawAmountToBalance(amount, { decimals: asset.decimals, symbol: name }, 3, true).display;
}
