import { z } from 'zod';

import { greaterThan } from '@/helpers/utilities';
import { logger } from '@/logger';

// ---- Wire enums (values mirror the platform `/v1/ramp` OpenAPI spec) --------

export enum OrderStatus {
  Unspecified = 'ORDER_STATUS_UNSPECIFIED',
  Pending = 'ORDER_STATUS_PENDING',
  Processing = 'ORDER_STATUS_PROCESSING',
  Completed = 'ORDER_STATUS_COMPLETED',
  Failed = 'ORDER_STATUS_FAILED',
}

export enum OrderFailureReason {
  Unspecified = 'ORDER_FAILURE_REASON_UNSPECIFIED',
  PaymentRejected = 'ORDER_FAILURE_REASON_PAYMENT_REJECTED',
}

export enum RampCryptoAsset {
  Unspecified = 'CRYPTO_ASSET_UNSPECIFIED',
  USDC = 'CRYPTO_ASSET_USDC',
}

export enum RampNetwork {
  Unspecified = 'NETWORK_UNSPECIFIED',
  ArbitrumTestnet = 'NETWORK_ARBITRUM_TESTNET',
  Base = 'NETWORK_BASE',
}

const cashRampNetworkSchema = z.union([z.literal(RampNetwork.ArbitrumTestnet), z.literal(RampNetwork.Base)]);

export type RampAsset = {
  asset: RampCryptoAsset.USDC;
  network: z.infer<typeof cashRampNetworkSchema>;
};

/** The wire carries ISO 8601; nothing displays these, so they land as epoch ms for the one reader that differences them. */
const epochMsSchema = z
  .string()
  .transform(value => new Date(value).getTime())
  .refine(Number.isFinite);

export type RampContractIssue = { code: string; path: string };

export function toRampContractIssues(issues: z.ZodIssue[], prefix: (string | number)[] = []): RampContractIssue[] {
  return issues.map(issue => ({ code: issue.code, path: [...prefix, ...issue.path].join('.') || '<root>' }));
}

export function reportRampContractViolation(source: string, issues: RampContractIssue[], metadata?: Record<string, unknown>): void {
  logger.warn(`[rampClient] normalized malformed response from ${source}`, { issues, ...metadata });
}

/** A value the client cannot use degrades to `undefined`, so a readable status is never lost to a field the order can do without. */
export const lenient = <S extends z.ZodTypeAny>(source: string, schema: S) =>
  schema.optional().catch(ctx => {
    reportRampContractViolation(source, toRampContractIssues(ctx.error.issues));
    return undefined;
  });

export const buyOrderSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal(OrderStatus.Pending) }),
  z.object({ status: z.literal(OrderStatus.Processing) }),
  z.object({
    status: z.literal(OrderStatus.Completed),
    completedTime: lenient('getOrder', epochMsSchema),
    createdTime: lenient('getOrder', epochMsSchema),
    cryptoAmount: lenient(
      'getOrder',
      z.object({
        amount: z.string().refine(value => greaterThan(value, 0)),
        asset: z
          .object({ asset: z.literal(RampCryptoAsset.USDC), network: cashRampNetworkSchema })
          .transform(({ network }) => ({ network })),
      })
    ),
    fiatAmount: lenient('getOrder', z.object({ amount: z.string(), currency: z.string() })),
    transactionHash: lenient('getOrder', z.string()),
    walletAddress: lenient('getOrder', z.string()),
  }),
  z.object({
    status: z.literal(OrderStatus.Failed),
    failureReason: z.nativeEnum(OrderFailureReason).catch(OrderFailureReason.Unspecified),
  }),
]);

export type BuyOrder = z.infer<typeof buyOrderSchema> & { id: string };

export type TerminalBuyOrder = Extract<BuyOrder, { status: OrderStatus.Completed | OrderStatus.Failed }>;

export function isTerminalBuyOrder(order: BuyOrder): order is TerminalBuyOrder {
  return order.status === OrderStatus.Completed || order.status === OrderStatus.Failed;
}

export class RampError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RampError';
  }
}
