import { address, type Address } from '@solana/addresses';
import { getBase64Decoder } from '@solana/codecs-strings';
import { type TransactionMessageBytesBase64 } from '@solana/transactions';
import { beforeEach, expect, it, vi } from 'vitest';

import { encodeTransactionMessage, type TestInstruction } from '@/features/solana/core/__fixtures__/transactionMessage';

import { getSolanaNetworkCost } from './solanaNetworkCost';
import { type createSolanaRpcWithTimeout } from './solanaRpc';

const WALLET = address('HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk');
const OTHER = address('GThUX1Atko4tqhN2NaiTazWSeFWMuiUvfFnyJyUghFMJ');
const MINT = address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
const TOKEN_ACCOUNT = address('9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin');
const SECOND_TOKEN_ACCOUNT = address('SysvarC1ock11111111111111111111111111111111');
const LOOKUP_TABLE = address('SysvarRent111111111111111111111111111111111');
const SYSTEM = address('11111111111111111111111111111111');
const TOKEN = address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const TOKEN_2022 = address('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
const ASSOCIATED_TOKEN = address('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');

const FEE = 5_000n;
const MINIMUM = 329_600n;
const TOKEN_RENT = 754_475n;
const rentFor = (bytes: bigint) => 2_575n * (128n + bytes);

const mocks = { fee: vi.fn(), rent: vi.fn(), accounts: vi.fn() };
const rpc = {
  getFeeForMessage: () => ({ send: mocks.fee }),
  getMinimumBalanceForRentExemption: (bytes: bigint) => ({ send: () => mocks.rent(bytes) }),
  getMultipleAccounts: (addresses: string[]) => ({ send: () => mocks.accounts(addresses) }),
} as unknown as ReturnType<typeof createSolanaRpcWithTimeout>;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.fee.mockResolvedValue({ value: FEE });
  mocks.rent.mockImplementation(async (bytes: bigint) => rentFor(bytes));
  mocks.accounts.mockImplementation(async (addresses: string[]) => ({ value: addresses.map(() => null) }));
});

// Account roles: 0 read-only, 1 writable, 3 writable signer.
const createTokenAccount = ({
  funder = WALLET,
  account = TOKEN_ACCOUNT,
  program = TOKEN,
  data = [1],
}: { funder?: Address; account?: Address; program?: Address; data?: number[] } = {}): TestInstruction => ({
  programAddress: ASSOCIATED_TOKEN,
  accounts: [
    { address: funder, role: 3 },
    { address: account, role: 1 },
    { address: WALLET, role: 3 },
    { address: MINT, role: 0 },
    { address: SYSTEM, role: 0 },
    { address: program, role: 0 },
  ],
  data: new Uint8Array(data),
});
const closeTokenAccount: TestInstruction = {
  programAddress: TOKEN,
  accounts: [
    { address: TOKEN_ACCOUNT, role: 1 },
    { address: WALLET, role: 3 },
    { address: WALLET, role: 3 },
  ],
  data: new Uint8Array([9]),
};
const u32 = (value: number) => [value, 0, 0, 0];
const u64 = (value: bigint) => [...new Uint8Array(new BigUint64Array([value]).buffer)];
const system = (data: number[], from: Address = WALLET): TestInstruction => ({
  programAddress: SYSTEM,
  accounts: [
    { address: from, role: 3 },
    { address: TOKEN_ACCOUNT, role: 1 },
  ],
  data: new Uint8Array(data),
});
const transfer = (lamports: bigint, from: Address = WALLET) => system([...u32(2), ...u64(lamports)], from);

function getCost(instructions: TestInstruction[], nativeInput = 0n, lookupTables?: Parameters<typeof encodeTransactionMessage>[2]) {
  const message = getBase64Decoder().decode(encodeTransactionMessage(WALLET, instructions, lookupTables)) as TransactionMessageBytesBase64;
  return getSolanaNetworkCost({ rpc, wallet: WALLET, message, nativeInput });
}

it('uses the network minimum and rent values that Solana reports', () => {
  expect(rentFor(0n)).toBe(MINIMUM);
  expect(rentFor(165n)).toBe(TOKEN_RENT);
});

it('keeps the minimum wallet balance when no account is opened', async () => {
  await expect(getCost([])).resolves.toEqual({ networkFee: FEE, accountReserve: MINIMUM });
});

it.each([[[]], [[0]], [[1]]])('counts the rent for a new token account created with data %j', async data => {
  await expect(getCost([createTokenAccount({ data })])).resolves.toMatchObject({ accountReserve: MINIMUM + TOKEN_RENT });
});

it('counts rent that the same transaction refunds, and a repeated create only once', async () => {
  const instructions = [createTokenAccount(), createTokenAccount(), closeTokenAccount];
  await expect(getCost(instructions)).resolves.toMatchObject({ accountReserve: MINIMUM + TOKEN_RENT });
});

it('skips accounts that already exist or that someone else pays for', async () => {
  mocks.accounts.mockImplementation(async (addresses: string[]) => ({
    value: addresses.map(item => (item === TOKEN_ACCOUNT ? { owner: TOKEN } : { owner: SYSTEM })),
  }));
  await expect(getCost([createTokenAccount()])).resolves.toMatchObject({ accountReserve: MINIMUM });
  await expect(getCost([createTokenAccount({ funder: OTHER, account: SECOND_TOKEN_ACCOUNT })])).resolves.toMatchObject({
    accountReserve: MINIMUM,
  });
  // An address that only holds SOL is not a token account yet.
  await expect(getCost([createTokenAccount({ account: SECOND_TOKEN_ACCOUNT })])).resolves.toMatchObject({
    accountReserve: MINIMUM + TOKEN_RENT,
  });
});

it('allows for the larger accounts of Token-2022 mints', async () => {
  const { accountReserve } = await getCost([createTokenAccount({ program: TOKEN_2022 })]);
  expect(accountReserve).toBe(MINIMUM + rentFor(200n));
});

it('counts an account it cannot identify because the address is in a lookup table', async () => {
  const { accountReserve } = await getCost([createTokenAccount()], 0n, { [LOOKUP_TABLE]: [TOKEN_ACCOUNT, TOKEN] });
  expect(accountReserve).toBeGreaterThanOrEqual(MINIMUM + TOKEN_RENT);
  expect(mocks.accounts).not.toHaveBeenCalled();
});

it('counts the SOL being swapped once, whether or not a direct transfer carries it', async () => {
  const input = 1_000_000n;
  await expect(getCost([transfer(400_000n), transfer(600_000n)], input)).resolves.toMatchObject({ accountReserve: MINIMUM });
  await expect(getCost([transfer(input), transfer(7n)], input)).resolves.toMatchObject({ accountReserve: MINIMUM + 7n });
  await expect(getCost([transfer(7n)], input)).resolves.toMatchObject({ accountReserve: MINIMUM + 7n });
  await expect(getCost([transfer(7n, OTHER)])).resolves.toMatchObject({ accountReserve: MINIMUM });
});

it('counts the rent of accounts created directly through the System Program', async () => {
  const seed = [1, 2, 3];
  const create = system([...u32(0), ...u64(TOKEN_RENT), ...u64(165n), ...new Uint8Array(32)]);
  const createWithSeed = system([...u32(3), ...new Uint8Array(32), ...u64(BigInt(seed.length)), ...seed, ...u64(11n), ...u64(165n)]);
  await expect(getCost([create])).resolves.toMatchObject({ accountReserve: MINIMUM + TOKEN_RENT });
  await expect(getCost([createWithSeed])).resolves.toMatchObject({ accountReserve: MINIMUM + 11n });
});

it.each([
  ['fee', () => mocks.fee.mockResolvedValue({ value: null })],
  ['rent', () => mocks.rent.mockRejectedValue(new Error('RPC unavailable'))],
  ['account', () => mocks.accounts.mockRejectedValue(new Error('RPC unavailable'))],
])('fails instead of treating an unknown %s as free', async (_name, fail) => {
  fail();
  await expect(getCost([createTokenAccount()])).rejects.toThrow();
});
