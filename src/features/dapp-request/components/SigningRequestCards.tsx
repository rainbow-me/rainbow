import React, { memo, useEffect, useState } from 'react';

import { EXPANDED_CARD_BOTTOM_INSET, GAS_BUTTON_SPACE } from '@/components/Transactions/constants';
import { Box } from '@/design-system';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { TransactionScanResultType } from '@/graphql/__generated__/metadataPOST';

import { getMessageCardStatus } from '../ui/getMessageCardStatus';
import { getApprovalRow } from '../ui/getSimulationRowContent';
import {
  useMessageScan,
  useTransactionPreview,
  type SigningMessage,
  type SigningRequest,
  type SigningTransaction,
} from '../ui/signingPreviewQueries';
import { SimulationEffectIcon, useSimulationIcons } from '../ui/SimulationEffectIcon';
import { EffectRow, SimulationRow } from '../ui/SimulationRow';
import { useSignedApproval } from '../ui/useSignedApproval';
import { useSigningTarget } from '../ui/useSigningTarget';
import { PERSONAL_SIGN } from '../utils/requestMethods';
import { MessageEffectRow } from './MessageEffectRow';
import { RequestDetailsCard } from './RequestDetailsCard';
import { RequestSimulationCard, type SimulationCardStatus } from './RequestSimulationCard';
import { SignedMessageCard } from './SignedMessageCard';

type Props<Request extends SigningRequest = SigningRequest> = {
  request: Request;
  currency: NativeCurrencyKey;
  insufficientBalance: boolean;
};

const MIN_SIMULATING_MS = 300;
const TRANSACTION_BOTTOM_INSET = EXPANDED_CARD_BOTTOM_INSET + GAS_BUTTON_SPACE;

/**
 * Keeps fee updates out of the preview. Only the active request type mounts
 * its queries.
 */
export const SigningRequestCards = memo(function SigningRequestCards({ request, currency, insufficientBalance }: Props) {
  return (
    <Box gap={14} style={{ zIndex: 2 }}>
      {'method' in request ? (
        <>
          {request.method === PERSONAL_SIGN ? (
            <RequestSimulationCard chainId={request.chainId} expandedCardBottomInset={EXPANDED_CARD_BOTTOM_INSET} status="personalSign" />
          ) : (
            <TypedMessagePreview request={request} currency={currency} />
          )}
          <SignedMessageCard expandedCardBottomInset={EXPANDED_CARD_BOTTOM_INSET} message={request.message} method={request.method} />
        </>
      ) : (
        <TransactionCards request={request} currency={currency} insufficientBalance={insufficientBalance} />
      )}
    </Box>
  );
});

function TransactionCards({ request, currency, insufficientBalance }: Props<SigningTransaction>) {
  const target = useSigningTarget(request.chainId, request.transaction?.to, request.transaction?.data);
  const { prepareIcon, preload } = useSimulationIcons();
  const { data, error, status: queryStatus } = useTransactionPreview(request, currency, prepareIcon);

  const failed = !!data && 'failed' in data;
  const rows = data && 'rows' in data ? data.rows : undefined;
  let status: SimulationCardStatus;
  if (queryStatus === 'loading') status = 'loading';
  else if (insufficientBalance) status = 'insufficientBalance';
  else if (failed) status = 'failed';
  else if (error || !rows) status = 'unavailable';
  else status = rows.length ? 'result' : 'empty';
  const visibleStatus = useVisibleCardStatus(status, failed || !!error);

  return (
    <>
      {preload}
      <RequestSimulationCard
        chainId={request.chainId}
        expandedCardBottomInset={TRANSACTION_BOTTOM_INSET}
        status={visibleStatus}
        nativeSymbol={request.nativeCurrency.symbol}
        failed={failed}
      >
        {visibleStatus === 'result'
          ? rows?.map((row, index) => {
              const asset = row.effect.asset;
              const contractName =
                asset.kind === 'collection' && asset.address.toLowerCase() === target?.address.toLowerCase() ? target.name : undefined;
              return <SimulationRow key={index} row={row} currency={currency} contractName={contractName} />;
            })
          : null}
      </RequestSimulationCard>
      <RequestDetailsCard
        address={request.address}
        chainId={request.chainId}
        expandedCardBottomInset={TRANSACTION_BOTTOM_INSET}
        isLoading={visibleStatus === 'loading'}
        noChanges={visibleStatus === 'empty'}
        target={target}
      />
    </>
  );
}

function TypedMessagePreview({ request, currency }: { request: SigningMessage; currency: NativeCurrencyKey }) {
  const { data, error, pending } = useMessageScan(request, currency);
  const local = useSignedApproval(request);

  const failed = !!data && 'failed' in data;
  const approval = !failed ? local.approval : undefined;
  const rows = data && 'rows' in data ? data.rows : null;

  const status = getMessageCardStatus(data, !!approval, local.pending || pending);
  const visibleStatus = useVisibleCardStatus(
    status,
    failed || (!approval && !!error) || status === TransactionScanResultType.Warning || status === TransactionScanResultType.Malicious
  );

  return (
    <RequestSimulationCard
      chainId={request.chainId}
      expandedCardBottomInset={EXPANDED_CARD_BOTTOM_INSET}
      status={visibleStatus}
      failed={failed}
    >
      {visibleStatus === 'loading' ? null : approval ? (
        <EffectRow
          content={getApprovalRow(approval.effect)}
          nft={false}
          icon={approval.icon ? <SimulationEffectIcon url={approval.icon} /> : null}
        />
      ) : (
        rows?.map((row, index) => <MessageEffectRow key={index} effect={row} currency={currency} />)
      )}
    </RequestSimulationCard>
  );
}

/**
 * Holds a visible spinner briefly, never the request or a warning.
 */
function useVisibleCardStatus(status: SimulationCardStatus, immediate: boolean): SimulationCardStatus {
  const [revealAt, setRevealAt] = useState(() => (status === 'loading' ? performance.now() + MIN_SIMULATING_MS : 0));
  const waiting = status !== 'loading' && !immediate && performance.now() < revealAt;

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setRevealAt(0), Math.max(0, revealAt - performance.now()));
    return () => clearTimeout(timer);
  }, [revealAt, waiting]);

  return waiting ? 'loading' : status;
}
