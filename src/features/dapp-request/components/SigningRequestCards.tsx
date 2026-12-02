import React, { memo, useEffect, useState, type ReactNode } from 'react';

import { EXPANDED_CARD_BOTTOM_INSET, GAS_BUTTON_SPACE } from '@/components/Transactions/constants';
import { Box } from '@/design-system';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { TransactionScanResultType } from '@/graphql/__generated__/metadataPOST';

import { getApprovalRow } from '../ui/getSimulationRowContent';
import { SimulationEffectIcon, useSimulationIcons } from '../ui/SimulationEffectIcon';
import { EffectRow, SimulationRow } from '../ui/SimulationRow';
import { useSigningTarget, type SigningTarget } from '../ui/useSigningTarget';
import { useSimulation, type SigningPreview, type SigningRequest } from '../ui/useSimulation';
import { PERSONAL_SIGN } from '../utils/requestMethods';
import { MessageEffectRow } from './MessageEffectRow';
import { RequestDetailsCard } from './RequestDetailsCard';
import { RequestSimulationCard, type SimulationCardStatus } from './RequestSimulationCard';
import { SignedMessageCard } from './SignedMessageCard';

type Props = {
  request: SigningRequest;
  currency: NativeCurrencyKey;
  nativeSymbol: string;
  insufficientBalance: boolean;
};

const MIN_SIMULATING_MS = 300;

/**
 * Owns the preview for one mounted request. Gas polling and signing controls do not
 * render this subtree unless the wallet's ability to cover the transaction changes.
 */
export const SigningRequestCards = memo(function SigningRequestCards({ request, currency, nativeSymbol, insufficientBalance }: Props) {
  const isMessage = 'method' in request;
  const target = useSigningTarget(
    request.chainId,
    isMessage ? undefined : request.transaction.to,
    isMessage ? undefined : request.transaction.data
  );
  const { prepareIcon, preload } = useSimulationIcons();
  const preview = useSimulation(request, currency, prepareIcon);
  const status = useCardStatus(preview, request, insufficientBalance);
  const failed = !!preview.data && 'failed' in preview.data;
  const bottomInset = EXPANDED_CARD_BOTTOM_INSET + (isMessage ? 0 : GAS_BUTTON_SPACE);

  return (
    <Box gap={14} style={{ zIndex: 2 }}>
      {preload}
      <RequestSimulationCard
        chainId={request.chainId}
        expandedCardBottomInset={bottomInset}
        status={status}
        failed={failed}
        nativeSymbol={nativeSymbol}
      >
        {status !== 'loading' && status !== 'insufficientBalance' && renderRows(preview.data, currency, target)}
      </RequestSimulationCard>
      {isMessage ? (
        <SignedMessageCard expandedCardBottomInset={bottomInset} message={request.message} method={request.method} />
      ) : (
        <RequestDetailsCard
          chainId={request.chainId}
          expandedCardBottomInset={bottomInset}
          isLoading={status === 'loading'}
          noChanges={status === 'empty'}
          address={request.address}
          target={target}
        />
      )}
    </Box>
  );
});

function renderRows(data: SigningPreview['data'], currency: NativeCurrencyKey, target?: SigningTarget): ReactNode {
  if (!data || 'failed' in data) return null;
  if ('approval' in data) {
    const { effect, icon } = data.approval;
    return <EffectRow content={getApprovalRow(effect)} nft={false} icon={icon ? <SimulationEffectIcon url={icon} /> : null} />;
  }

  return data.rows?.map((row, index) => {
    if (!('effect' in row)) return <MessageEffectRow key={index} effect={row} currency={currency} />;

    const asset = row.effect.asset;
    const contractName =
      asset.kind === 'collection' && asset.address.toLowerCase() === target?.address.toLowerCase() ? target?.name : undefined;
    return <SimulationRow key={index} row={row} currency={currency} contractName={contractName} />;
  });
}

/**
 * Keeps the first loading state visible briefly without postponing a fetch or holding back a warning.
 */
function useCardStatus(
  { data, pending, error }: SigningPreview,
  request: SigningRequest,
  insufficientBalance: boolean
): SimulationCardStatus {
  const [revealAt, setRevealAt] = useState(() => (pending ? performance.now() + MIN_SIMULATING_MS : 0));
  const scan = data?.scan;
  const risk = scan === TransactionScanResultType.Warning || scan === TransactionScanResultType.Malicious;
  const failed = !!data && 'failed' in data;
  const waiting = !pending && !risk && !failed && !error && performance.now() < revealAt;

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setRevealAt(0), Math.max(0, revealAt - performance.now()));
    return () => clearTimeout(timer);
  }, [revealAt, waiting]);

  if (risk) return scan;
  if (pending || waiting) return 'loading';
  if (insufficientBalance) return 'insufficientBalance';
  if ('method' in request && request.method === PERSONAL_SIGN) return 'personalSign';
  if (failed) return 'failed';
  if (error || !data) return 'unavailable';
  if ('approval' in data) return 'approval';
  if (!data.rows) return 'unavailable';
  if (!data.rows.length && (!('method' in request) || scan === TransactionScanResultType.Ok)) return 'empty';
  return 'result';
}
