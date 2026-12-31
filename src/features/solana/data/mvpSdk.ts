import { getBase64Decoder } from '@solana/codecs-strings';
import { type TransactionMessageBytesBase64 } from '@solana/transactions';
import { type Address } from 'viem';

import { canUseDelegatedExecution } from '@/features/delegation/utils/willDelegate';
import { getRelayV2Service } from '@/features/solana/data/relayService';
import { getSolanaSource } from '@/features/wallet/data/enableSolanaAccount';
import { logger } from '@/logger';
import { getPlatformClient } from '@/resources/platform/client';
import { useWalletsStore } from '@/state/wallets/walletsStore';
import { configure, delegation, type RelayExecutionId, type RelayServiceClient } from '@rainbow-me/solana-sdk';

let configuredRelay: RelayServiceClient | undefined;
type WalletStep = Awaited<ReturnType<RelayServiceClient['prepare']>>['walletProgram'][number];
export type WalletTransaction = Extract<WalletStep, { kind: 'sendTransaction' }>['transaction'];

const SUBMISSION_CALLBACKS = new Map<RelayExecutionId, () => void>();

// shortcut: the preview SDK hides wallet steps; retain review facts until it exposes them on PreparedRouteExecution.
const routeReviewDetails = new Map<
  RelayExecutionId,
  { willDelegate: boolean; walletTransactions: WalletTransaction[]; solanaMessage?: TransactionMessageBytesBase64 }
>();

export function onSolanaMvpSubmission(executionId: RelayExecutionId, callback: () => void): () => void {
  SUBMISSION_CALLBACKS.set(executionId, callback);
  return () => SUBMISSION_CALLBACKS.delete(executionId);
}

export function takeRouteReviewDetails(executionId: RelayExecutionId) {
  const details = routeReviewDetails.get(executionId);
  routeReviewDetails.delete(executionId);
  if (!details) throw new Error('Unable to complete the swap.');
  return details;
}

/** The preview SDK keeps its own Smart Wallet setting in memory, so copy the user's setting before preparing an EVM route. */
export async function syncSmartWalletSetting(address: Address): Promise<void> {
  if (canUseDelegatedExecution(address)) delegation.enable(address);
  else delegation.disable(address);
  // On first use the SDK store applies this change only after its async storage loads, one microtask later.
  await Promise.resolve();
}

/** Returns false when the user's Smart Wallet setting changed after the last EVM route was prepared. */
export function isSmartWalletSettingCurrent(address: Address): boolean {
  return delegation.isEnabled(address) === canUseDelegatedExecution(address);
}

export function configureSolanaMvpSdk(): RelayServiceClient {
  getSolanaSource();
  if (configuredRelay) return configuredRelay;
  const relayService = getRelayV2Service();
  configure({
    platformClient: getPlatformClient(),
    logger: logger.createServiceLogger(logger.DebugContext.sdk),
    getCurrentAddress: $ => $(useWalletsStore, state => state.accountAddress),
    // The preview SDK hardcodes the same cache key as production. Keep its cache transient and unsynced.
    storeOptions: {
      storage: {
        async: true,
        get: async () => undefined,
        set: async () => undefined,
        delete: async () => undefined,
        clearAll: async () => undefined,
        contains: async () => false,
        getAllKeys: async () => [],
      },
      sync: { engine: { sessionId: 'solana-mvp', register: () => ({ destroy: () => undefined, hydrated: () => true, publish: null }) } },
      shouldEnable: () => true,
    },
    relayService: {
      ...relayService,
      execute: request => {
        // Track before dispatch; persistence follows the shared queue’s delay.
        SUBMISSION_CALLBACKS.get(request.executionId)?.();
        SUBMISSION_CALLBACKS.delete(request.executionId);
        return relayService.execute(request);
      },
      prepare: async request => {
        const prepared = await relayService.prepare(request);
        if (request.intent.kind === 'asset-route') {
          const step = prepared.walletProgram[0];
          routeReviewDetails.set(prepared.executionId, {
            willDelegate: prepared.walletProgram.some(step => step.kind === 'signAuthorization'),
            walletTransactions: prepared.walletProgram.flatMap(step => (step.kind === 'sendTransaction' ? [step.transaction] : [])),
            solanaMessage:
              step?.kind === 'signTransaction'
                ? (getBase64Decoder().decode(step.transaction.messageBytes) as TransactionMessageBytesBase64)
                : undefined,
          });
          // Rejected preparations and gasless Solana quotes never consume their review facts, so bound them.
          if (routeReviewDetails.size > 8) {
            const oldest = routeReviewDetails.keys().next().value;
            if (oldest) routeReviewDetails.delete(oldest);
          }
        }
        return prepared;
      },
    },
  });
  configuredRelay = relayService;
  return relayService;
}
