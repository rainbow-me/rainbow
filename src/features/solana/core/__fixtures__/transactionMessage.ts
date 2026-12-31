import { type Address } from '@solana/addresses';
import {
  appendTransactionMessageInstructions,
  compileTransactionMessage,
  compressTransactionMessageUsingAddressLookupTables,
  createTransactionMessage,
  getCompiledTransactionMessageEncoder,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/transaction-messages';

type Lifetime = Parameters<typeof setTransactionMessageLifetimeUsingBlockhash>[0];
export type TestInstruction = Parameters<typeof appendTransactionMessageInstructions>[0][number];

export function encodeTransactionMessage(
  feePayer: Address,
  instructions: TestInstruction[] = [],
  lookupTables: Record<Address, Address[]> = {}
) {
  const message = setTransactionMessageLifetimeUsingBlockhash(
    { blockhash: '11111111111111111111111111111111', lastValidBlockHeight: 1n } as Lifetime,
    setTransactionMessageFeePayer(feePayer, createTransactionMessage({ version: 0 }))
  );
  return getCompiledTransactionMessageEncoder().encode(
    compileTransactionMessage(
      compressTransactionMessageUsingAddressLookupTables(appendTransactionMessageInstructions(instructions, message), lookupTables)
    )
  );
}
