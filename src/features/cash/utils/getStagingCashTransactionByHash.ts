import { isHash } from 'viem';
import { z } from 'zod';

import { buildTransactionTitle, TransactionStatus, type MinedTransaction, type TransactionType } from '@/entities/transactions';
import { RPC_PROXY_API_KEY, RPC_PROXY_BASE_URL } from '@/env';
import { ChainId, ChainName } from '@/features/network/types/backendNetworks';
import { rainbowFetch } from '@/framework/data/http/rainbowFetch';

import { USES_STAGING_PLATFORM } from '../services/cashPlatformClient';

// Coinflow sandbox settles staging Apple Pay orders on Base Sepolia while GetOrder reports NETWORK_BASE,
// and neither Rainbow's transaction API nor the default RPC proxy serves chain 84532 without custom_rpc.
const BASE_SEPOLIA_RPC_URL = 'https://sepolia.base.org';

const hexQuantitySchema = z.string().regex(/^0x[0-9a-fA-F]+$/);

const receiptSchema = z.object({
  blockNumber: hexQuantitySchema,
  blockTimestamp: hexQuantitySchema.optional(),
  from: z.string().nullable().optional(),
  gasUsed: hexQuantitySchema.optional(),
  status: z.enum(['0x0', '0x1']),
  to: z.string().nullable().optional(),
  transactionHash: z.string().optional(),
});

const rpcReceiptResponseSchema = z.object({
  error: z.object({ message: z.string().optional() }).optional(),
  result: receiptSchema.nullable().optional(),
});

export function shouldFetchStagingCashTransaction({
  chainId,
  originalType,
}: {
  chainId: ChainId;
  originalType?: TransactionType;
}): boolean {
  return USES_STAGING_PLATFORM && originalType === 'purchase' && chainId === ChainId.base;
}

export async function getStagingCashTransactionByHash({
  abortController,
  address,
  chainId,
  hash,
}: {
  abortController?: AbortController | null;
  address: string;
  chainId: ChainId;
  hash: string;
}): Promise<MinedTransaction | null> {
  if (!isHash(hash) || !RPC_PROXY_BASE_URL || !RPC_PROXY_API_KEY) return null;

  const url = `${RPC_PROXY_BASE_URL}/${ChainId.baseSepolia}/${RPC_PROXY_API_KEY}?custom_rpc=${encodeURIComponent(BASE_SEPOLIA_RPC_URL)}`;
  const { data } = await rainbowFetch<unknown>(url, {
    abortController,
    body: JSON.stringify({
      id: 1,
      jsonrpc: '2.0',
      method: 'eth_getTransactionReceipt',
      params: [hash],
    }),
    method: 'post',
  });

  const parsed = rpcReceiptResponseSchema.parse(data);
  if (parsed.error) {
    throw new Error(parsed.error.message || 'Base Sepolia RPC error');
  }
  const receipt = parsed.result;
  if (!receipt) return null;

  const blockNumber = Number(receipt.blockNumber);
  if (!Number.isSafeInteger(blockNumber)) return null;

  const parsedBlockTimestamp = receipt.blockTimestamp ? Number(receipt.blockTimestamp) : NaN;
  const minedAt = Number.isSafeInteger(parsedBlockTimestamp) ? parsedBlockTimestamp : Math.floor(Date.now() / 1000);
  const status = receipt.status === '0x1' ? TransactionStatus.confirmed : TransactionStatus.failed;

  return {
    blockNumber,
    chainId,
    confirmations: 1,
    from: receipt.from ?? null,
    gasUsed: receipt.gasUsed ? BigInt(receipt.gasUsed).toString() : undefined,
    hash: (receipt.transactionHash || hash).toLowerCase(),
    minedAt,
    network: ChainName.base,
    nonce: null,
    status,
    title: buildTransactionTitle('purchase', status),
    to: receipt.to ?? address,
    type: 'purchase',
  };
}
