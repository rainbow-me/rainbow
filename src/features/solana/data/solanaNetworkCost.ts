import { type Address } from '@solana/addresses';
import { getBase64Encoder } from '@solana/codecs-strings';
import { getCompiledTransactionMessageDecoder } from '@solana/transaction-messages';
import { type TransactionMessageBytesBase64 } from '@solana/transactions';

import { type createSolanaRpcWithTimeout } from '@/features/solana/data/solanaRpc';

const SYSTEM_PROGRAM = '11111111111111111111111111111111';
const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const ASSOCIATED_TOKEN_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';

const TOKEN_ACCOUNT_BYTES = 165n;
/** Token-2022 accounts grow with the mint's extensions. This covers every extension a new associated account starts with. */
const EXTENDED_TOKEN_ACCOUNT_BYTES = 200n;

const UNKNOWN_COST = 'Unable to estimate the Solana network fee. Review a fresh quote.';

type SolanaRpc = ReturnType<typeof createSolanaRpcWithTimeout>;

/**
 * What a transaction costs the wallet that sends it, in lamports.
 *
 * `accountReserve` is the SOL needed besides the fee and the SOL being swapped: the rent for the accounts the transaction opens and the
 * minimum balance the wallet must keep. It includes rent refunded later in the same transaction, because the wallet pays that up front.
 * It leaves out accounts that other programs open internally, which the message doesn't show.
 */
export async function getSolanaNetworkCost({
  rpc,
  wallet,
  message,
  nativeInput,
}: {
  rpc: SolanaRpc;
  wallet: Address;
  message: TransactionMessageBytesBase64;
  /** The SOL being swapped, or zero for a token. */
  nativeInput: bigint;
}): Promise<{ networkFee: bigint; accountReserve: bigint }> {
  const { tokenAccounts, systemDebits } = readWalletCosts(message, wallet);
  const [fee, minimumBalance, rent] = await Promise.all([
    rpc.getFeeForMessage(message, { commitment: 'confirmed' }).send(),
    rpc.getMinimumBalanceForRentExemption(0n, { commitment: 'confirmed' }).send(),
    getTokenAccountRent(rpc, tokenAccounts),
  ]);
  if (fee.value === null) throw new Error(UNKNOWN_COST);
  // The SOL being swapped usually leaves the wallet through these debits, so count it once.
  const otherDebits = systemDebits >= nativeInput ? systemDebits - nativeInput : systemDebits;
  return { networkFee: fee.value, accountReserve: minimumBalance + rent + otherDebits };
}

/** `address` is undefined when the account comes from a lookup table. */
type NewTokenAccount = { address: Address | undefined; bytes: bigint };

async function getTokenAccountRent(rpc: SolanaRpc, tokenAccounts: NewTokenAccount[]): Promise<bigint> {
  const addresses = tokenAccounts.flatMap(({ address }) => address ?? []);
  const existing = addresses.length
    ? await rpc.getMultipleAccounts(addresses, { commitment: 'confirmed', encoding: 'base64', dataSlice: { offset: 0, length: 0 } }).send()
    : undefined;
  // An address that only received SOL still belongs to the System Program, and opening a token account there still costs rent.
  const opened = new Set(addresses.filter((_, index) => (existing?.value[index]?.owner ?? SYSTEM_PROGRAM) !== SYSTEM_PROGRAM));
  const rents = await Promise.all(
    tokenAccounts
      .filter(({ address }) => !address || !opened.has(address))
      .map(({ bytes }) => rpc.getMinimumBalanceForRentExemption(bytes, { commitment: 'confirmed' }).send())
  );
  return rents.reduce<bigint>((total, rent) => total + rent, 0n);
}

/** Reads the token accounts that the wallet pays to open and the SOL that it sends directly. */
function readWalletCosts(message: TransactionMessageBytesBase64, wallet: Address) {
  const compiled = getCompiledTransactionMessageDecoder().decode(getBase64Encoder().encode(message));
  if (compiled.version === 1) throw new Error(UNKNOWN_COST);

  // Keyed by account, because a transaction can include the same create instruction twice.
  const tokenAccounts = new Map<number, NewTokenAccount>();
  let systemDebits = 0n;
  for (const { programAddressIndex, accountIndices = [], data = new Uint8Array() } of compiled.instructions) {
    // Signers and programs are never loaded from a lookup table.
    if (compiled.staticAccounts[accountIndices[0]] !== wallet) continue;
    const program = compiled.staticAccounts[programAddressIndex];
    if (program === ASSOCIATED_TOKEN_PROGRAM && (data.length === 0 || data[0] === 0 || data[0] === 1)) {
      const [, account, , , , tokenProgram] = accountIndices;
      tokenAccounts.set(account, {
        address: compiled.staticAccounts[account],
        bytes: compiled.staticAccounts[tokenProgram] === TOKEN_PROGRAM ? TOKEN_ACCOUNT_BYTES : EXTENDED_TOKEN_ACCOUNT_BYTES,
      });
    } else if (program === SYSTEM_PROGRAM) {
      systemDebits += readSystemDebit(new DataView(data.buffer, data.byteOffset, data.byteLength));
    }
  }
  return { tokenAccounts: [...tokenAccounts.values()], systemDebits };
}

function readSystemDebit(data: DataView): bigint {
  switch (data.getUint32(0, true)) {
    case 0: // CreateAccount
    case 2: // Transfer
      return data.getBigUint64(4, true);
    case 3: // CreateAccountWithSeed, where the lamports follow the base address and the seed
      return data.getBigUint64(44 + Number(data.getBigUint64(36, true)), true);
    default:
      return 0n;
  }
}
