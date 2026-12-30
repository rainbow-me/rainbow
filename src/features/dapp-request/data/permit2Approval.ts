import * as Address from 'ox/Address';
import isEqual from 'react-fast-compare';
import { z } from 'zod';

import { getPermit2Candidate } from '@/features/simulation/permit2';

const UNSIGNED_INTEGER_PATTERN = /^(?:[0-9]+|0x[\da-f]+)$/i;

const signedTypes = {
  EIP712Domain: [
    { name: 'name', type: 'string' },
    { name: 'chainId', type: 'uint256' },
    { name: 'verifyingContract', type: 'address' },
  ],
  PermitSingle: [
    { name: 'details', type: 'PermitDetails' },
    { name: 'spender', type: 'address' },
    { name: 'sigDeadline', type: 'uint256' },
  ],
  PermitDetails: [
    { name: 'token', type: 'address' },
    { name: 'amount', type: 'uint160' },
    { name: 'expiration', type: 'uint48' },
    { name: 'nonce', type: 'uint48' },
  ],
};

const address = z.custom<Address.Address>(value => typeof value === 'string' && Address.validate(value, { strict: false }));

function uint(bits: number): z.ZodType<bigint, z.ZodTypeDef, string | number> {
  const max = 2n ** BigInt(bits) - 1n;
  return z
    .union([z.number().int().safe().nonnegative(), z.string().max(78).regex(UNSIGNED_INTEGER_PATTERN)])
    .transform(BigInt)
    .pipe(z.bigint().max(max));
}

const uint48 = uint(48).transform(Number);
const envelope = z.object({
  primaryType: z.literal('PermitSingle'),
  domain: z.object({ name: z.literal('Permit2'), chainId: uint(256), verifyingContract: address }),
  types: z.unknown().refine(types => isEqual(signedTypes, types)),
  message: z.object({
    details: z.object({ token: address, amount: uint(160), expiration: uint48, nonce: uint48 }),
    spender: address,
    sigDeadline: uint(256),
  }),
});

/** The allowance requested by a PermitSingle message, before deployment verification. */
export type Permit2Approval = z.output<typeof envelope>['message'];

/**
 * Recognizes a single spending allowance at the candidate address; its deployment must still be verified.
 * A positive grant must have a future spending window; a zero cap removes spending authority regardless of expiry.
 */
export function readPermit2Approval(message: string, chainId: number): Permit2Approval | undefined {
  let json: unknown;
  try {
    json = JSON.parse(message);
  } catch {
    return undefined;
  }

  const parsed = envelope.safeParse(json);
  if (!parsed.success) return undefined;

  const { domain, message: permit } = parsed.data;
  if (domain.chainId !== BigInt(chainId) || !Address.isEqual(domain.verifyingContract, getPermit2Candidate(chainId))) return undefined;

  const now = Math.floor(Date.now() / 1000);
  if (permit.sigDeadline < now) return undefined;
  if (permit.details.amount > 0n && permit.details.expiration < now) return undefined;
  return permit;
}
