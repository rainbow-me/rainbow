# EVM transaction effects

`simulateTransaction` returns interpreted wallet effects for an opaque transaction.
It uses the existing chain RPC and native metadata; its only external dependency is Ox.

```ts
import { simulateTransaction } from './simulation';

const result = await simulateTransaction({ transaction, rpcUrl, nativeCurrency, signal });
```

`transaction` is an Ox transaction request with `from` and `chainId` required. `nativeCurrency` is the
selected chain's existing `{ symbol, decimals }`.

An optional `onAssetsDiscovered` callback identifies native movement, candidate ERC-20 contracts, NFT IDs and collection-wide approvals before the state reads. A candidate need not produce a final effect. Lookups for prices, names and artwork belong to the consumer.

## Consumer result

A successful result has an `effects` array. Each effect already contains its
action and a complete asset label. Quantities are exact, positive display strings.
The module owns direction, decimal scaling, permission classification, and label
fallbacks. No token ABI, bigint sentinel, or zero-address rule belongs in a consumer.

```ts
// Representative returned effects; tokenAddress and spender retain their identities.
[
  { action: 'send', asset: { kind: 'token', address: tokenAddress, label: 'USDC' }, quantity: { value: '25.5', unit: 'token' } },
  { action: 'approve', asset: { kind: 'token', address: tokenAddress, label: 'USDC' }, spender, quantity: 'unlimited' },
  { action: 'revoke', asset: { kind: 'token', address: tokenAddress, label: 'USDC' }, spender },
];
```

The consumer localizes the named actions and the `unlimited`, `all`, and `base`
unit labels. Finite approval quantities are exact limits, not approximate transfer
amounts. Collection-wide approval has quantity `all`.
ERC-20 permissions compare initial and final allowances: increases are `approve`,
positive reductions are `reduceApproval`, removals are `revoke`, and unchanged
allowances are omitted. Only the full uint256 allowance is labeled unlimited;
smaller token-specific sentinels are shown as their measured amount. Permission
quantities always name the resulting limit;
`reduceApproval` means reducing it **to** that quantity. Spending an existing
allowance therefore cannot appear as a new approval. NFT and operator rows
describe the final assignment made by their approval events.
NFT labels already include `#tokenId`, and token IDs are also supplied as strings
for identity and navigation. An NFT revocation has `spender: null` when the prior
approved address is unknown; its zero-address sentinel stays internal.

Permissions measured inside Permit2 use the same approval, reduction, revocation and unavailable
actions, with `via: 'permit2'` and the spender. An active grant reports its resulting
limit and `expiresAt`: the last valid Unix second, or `null` for maximum duration.
An unlimited amount can still expire. A lower limit is a reduction only if it does not
extend the expiry. Changing only the expiry of an active limit is a change. These permissions are independent of the ERC-20 approval to Permit2.

Symbols are limited to 24 Unicode code points plus an ellipsis. Whitespace, control
characters, and invisible formatting characters are treated as separators; an empty
or missing symbol falls back to the contract address, or `NFT #tokenId` for an individual NFT. Missing
decimals produce an exact quantity in explicitly identified base units. A failed
balance or permission read produces an `unavailable` effect for that subject;
it cannot become a zero amount, a revocation, or an invented direction.

A reverted result includes its message and revert data, without effects. Both
outcomes include `gasUsed` and the selected parent `blockHash`. RPC failures and
incomplete measurement batches reject the operation.

## Internal execution

Discovery executes the transaction at a pinned parent hash. The module then reads
initial balances and allowances in a separate simulation and replays the unchanged
transaction followed by final reads. The original transaction always comes first.
Both read sets reuse the timestamp returned by discovery. `internal/ContractReader.sol`
performs bounded `STATICCALL`s and reverts its encoded results, requiring no deployed
helper.

`transactionLogs.ts` owns event discovery and ordering. `tokenBalances.ts` and
`tokenApprovals.ts` each prepare their reads together with the interpretation of
those results. `contractReader.ts` binds every read to its result position, so
interpretation does not reconstruct the batch layout. `tokenMetadata.ts` resolves
labels and units once per contract and shares them with its changes.

Only discovery enables native transfer tracing. Empty read sets make no RPC call;
native-only and zero-net NFT effects require no measurement replay.

Coverage includes native transfers, ERC-20 balances and allowances, ERC-721
transfers and token approvals, ERC-1155 single/batch transfers, operator approvals,
EIP-2612 approval events, and WETH-style deposits and withdrawals. ERC-20 and
ERC-1155 quantities come from state reads; ERC-721 quantities follow standard
one-token transfer events. ERC-20 permission changes compare both states;
NFT and operator approval assignments are read from the final state.

Wallet-owned `Approval`, `Permit`, and `Lockdown` events at the Permit2 candidate address
identify allowance slots. Only those transactions need an `eth_getCode` read. It runs at the
same parent block as the measurements; an unrecognized deployment makes the preview unavailable.

[Deployment verification](./permit2.ts) uses the [verified Ethereum compiler output](https://sourcify.dev/server/v2/contract/1/0x000000000022D473030F116dDEE9F6B43aC78BA3?fields=compilation,runtimeBytecode).
The two immutable words must match the chain ID and EIP-712 domain separator. With those words
zeroed, the full runtime must match the recompiled template. [ZKsync Era](https://explorer.zksync.io/address/0x0000000000225e31D15943971F47aD3022F714Fa#contract)
has a different address and build, checked against its exact deployed code hash.

Discovery is event-based: a silent change to an unmentioned slot or asset cannot
be reported. Off-chain signatures are not transactions and are not simulated.

The signing preview uses `validation: false` and does not supply the gas limit or
price selected at confirmation. On Geth the default simulated base fee is zero.
Contracts that depend on gas or block-header values can execute differently when
mined. Native quantities exclude gas fees; a successful preview does not establish
broadcast validity or quote the full network fee.

## Endpoint requirement

The RPC must support `eth_simulateV1` with contract-creation calls and consistent
context for requests pinned to the same parent. Geth 1.17.10 supports this path.
Anvil 1.7.1 exposes the method but rejects constructor calls. Rainbow’s configured
Ethereum, Arbitrum and Base endpoints handled the pinned simulation and reader calls.

Reader bytecode is compiled from `internal/ContractReader.sol` with Solidity 0.8.30,
optimizer runs 200, EVM Paris, and `metadata.bytecodeHash: 'none'`.

## Running the invariant tests

`yarn test src/features/simulation` runs the wallet accounting and permission cases
without a node. To include the execution cases, start a disposable local Geth and
run the same suite in a second terminal:

```sh
geth --dev --http --http.addr 127.0.0.1 --ipcdisable
```

```sh
SIMULATION_GETH_RPC_URL=http://127.0.0.1:8545 yarn test src/features/simulation
```

The test simulates a token constructor against the dev chain; it does not fork a
network, require a key, or broadcast a transaction. Stop Geth with Ctrl-C.
