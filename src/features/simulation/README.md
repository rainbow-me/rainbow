# EVM transaction simulation

`simulateTransaction` uses `eth_simulateV1` on the selected chain’s RPC endpoint to determine how an unsigned transaction affects the signing wallet’s balances and approvals. Native transfer traces and token events identify wallet activity throughout the call tree and determine which contract reads are needed. The engine requires neither the destination contract’s ABI nor a separate simulation service.

## API

Pass an unsigned Ox transaction request with the signing wallet as `from`, along with the RPC URL and native asset for its `chainId`. This call previews a 1 ETH deposit into WETH:

```ts
import * as AbiFunction from 'ox/AbiFunction';

import { simulateTransaction } from '@/features/simulation/simulation';

const result = await simulateTransaction({
  transaction: { chainId, from: wallet, to: weth, data: AbiFunction.getSelector('deposit()'), value: 10n ** 18n },
  rpcUrl,
  nativeAsset: { symbol: 'ETH', decimals: 18 },
  onAssetsDiscovered: prefetchMetadata,
  signal,
});
```

Use the optional `onAssetsDiscovered` callback to fetch metadata while the engine measures wallet effects. It runs after the initial execution succeeds, before token state reads, and reports native movement, token contracts, NFT IDs, and collections. An event can identify a balance or allowance that the transaction leaves unchanged, so a discovered asset need not appear in the final effects.

On success, `result.effects` describes the wallet’s net transfers and spending permissions. For the deposit above:

```ts
[
  { action: 'send', asset: { kind: 'native', label: 'ETH' }, quantity: { value: '1', unit: 'token' } },
  { action: 'receive', asset: { kind: 'token', address: weth, label: 'WETH' }, quantity: { value: '1', unit: 'token' } },
];
```

Both [result types](./types.ts) include the parent `blockHash` and the original transaction’s `gasUsed`:

- **`status: 'success'`** includes `effects`. An empty array means the engine found no supported wallet changes. If a balance or approval cannot be read, the array includes an `unavailable` action for that asset with `subject: 'balance'` or `'approval'`. Other effects remain available.
- **`status: 'reverted'`** includes the original execution’s revert `message` and `data`, without effects. The discovery callback does not run.

The promise rejects on RPC failure, cancellation via `signal`, or expiry of the shared 10-second deadline. It also rejects if the engine cannot pin the parent block, reproduce the simulated timestamp, decode a complete read batch, or verify a candidate Permit2 deployment. A revert on replay rejects the promise rather than returning `status: 'reverted'`: the original execution succeeded, but its effects could not be measured.

### Effects

Transfer amounts are unsigned; `action` gives the direction, and native transfers exclude gas fees. With `unit: 'token'`, `quantity.value` is an exact decimal string with the scale already applied. If token decimals are unreadable, the engine returns the unscaled integer as a string with `unit: 'base'`. The caller chooses display precision, localizes actions and units, and supplies prices and artwork.

The engine uses the token’s onchain symbol for `asset.label`, sanitizing it for display and falling back to the contract address if no usable symbol remains. Individual NFT labels take the form `<symbol> #<id>` or `NFT #<id>`. Because different contracts can publish the same symbol, look up metadata by chain and contract address, plus `tokenId` for an individual NFT.

Approval effects report the **resulting permission**:

- **ERC-20:** An increase in spending authority is `approve`. A transfer can consume an allowance and emit `Approval`. The engine reports a decrease only when the wallet’s calls request the resulting limit for that spender. It recognizes `approve`, onchain EIP-2612 `permit`, `increaseAllowance`, and `decreaseAllowance`. A lower positive limit is `reduceApproval`; zero is `revoke`. Unchanged limits are omitted. Only the `uint256` maximum is `'unlimited'`.
- **NFTs:** Unchanged permissions are omitted. A transfer clears the previous owner’s grant, so the wallet starts with no individual approval for an NFT it receives. A single-token grant names the spender and token ID. Revoking it returns `spender: null` because no individual approval remains for that ID. An operator grant names the operator as `spender`, with `asset.kind: 'collection'` and `quantity: 'all'` scoped to that collection.
- **Permit2:** A spender’s allowance through Permit2 (`via: 'permit2'`) is reported separately from the ERC-20 allowance granted to Permit2 itself. Active grants report both their cap and `expiresAt`, the last valid Unix second or `null` for maximum duration. Even an `'unlimited'` cap (the `uint160` maximum) can expire.

  The engine compares the initial and final Permit2 allowances at the simulated timestamp, counting expired grants as zero. Loss of an active grant is `revoke`. A lower positive cap is `reduceApproval` only if the expiry is not extended. Any other change to the cap or expiry that leaves the grant active is `approve` with the resulting terms.

## Discovery and measurement

The engine pins the latest block by hash and simulates the transaction with native transfer tracing enabled. The RPC trace and protocol transfer events can report the same native movement. When the protocol reports movement for the wallet, the engine uses its net amount instead of the trace. ERC-721 transfers are netted in event order. For ERC-20 and ERC-1155 balances, events identify which balances to inspect; the amounts come from comparing balances before and after execution, not from event arguments. A token balance or permission that no matching event identifies is not read.

| Wallet activity   | What identifies it                                           | What determines the effect                                         |
| ----------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ |
| Native transfer   | Protocol transfer events or RPC trace                        | Net value sent or received                                         |
| ERC-20 balance    | `Transfer`, WETH-style `Deposit` or `Withdrawal`             | Change in `balanceOf(wallet)`                                      |
| ERC-721 transfer  | `Transfer` with an indexed token ID                          | Net movement of that ID in the transfer events                     |
| ERC-1155 balance  | `TransferSingle` or `TransferBatch`                          | Change in `balanceOf(wallet, id)`                                  |
| ERC-20 allowance  | `Approval`, including from an onchain `permit`               | `allowance(owner, spender)`; decreases must match a wallet call    |
| NFT approval      | `Approval` or `ApprovalForAll`                               | Change in `getApproved(id)` or `isApprovedForAll(owner, operator)` |
| Permit2 allowance | `Approval`, `Permit`, or `Lockdown` at the candidate address | Change in `allowance(owner, token, spender)` (amount and expiry)   |

Set `nativeAsset.erc20Address` when an ERC-20 contract shares the native balance. Its transfers count toward the native balance only; its allowances use the contract’s decimals. If native funds move through that interface without a protocol transfer event for the wallet, the native balance change is unavailable: the RPC trace may omit that movement.

[Discovery](./internal/transactionLogs.ts) processes ERC-721 events in order because a transfer clears any preceding individual approval for that token ID.

Initial and final reads run in parallel in separate simulated blocks with the same parent hash and timestamp. The initial block contains only reader calls. The final block executes the original transaction once, before all reader calls. Each block needs just one RPC request, even when the [EIP-3860 initcode limit](https://eips.ethereum.org/EIPS/eip-3860) requires multiple reader calls. The engine skips blocks with no reads. ERC-721 transfers alone need no initial reads; native-only transfers and ERC-721 round trips with no other token activity need neither block.

The [reader](./internal/ContractReader.sol) batches gas-capped `STATICCALL`s in a constructor that reverts with their results, so no deployed helper is needed. Even a reverted creation advances the sender’s nonce: running the reader before the transaction in the same simulation could change the address of a contract the wallet creates.

Each read records whether the target has code. If the transaction creates a token contract, the wallet starts with zero balance and zero ERC-20 allowances for that token. A failed balance or permission getter on an existing contract instead leaves the value unknown.

When the candidate Permit2 address emits an allowance event naming the signer as owner, the engine verifies the emitter’s bytecode at the pinned parent hash in parallel with the allowance reads. For the [standard deployment][standard], the embedded chain ID and EIP-712 domain separator must match the chain and address, and the remaining runtime must match the verified Ethereum build. The [ZKsync Era deployment][era] uses a distinct address and is checked against its full runtime hash. A mismatch rejects the preview.

[standard]: https://sourcify.dev/server/v2/contract/1/0x000000000022D473030F116dDEE9F6B43aC78BA3?fields=compilation,runtimeBytecode
[era]: https://explorer.zksync.io/address/0x0000000000225e31D15943971F47aD3022F714Fa#contract

The RPC endpoint must support native transfer tracing, contract creation, and timestamp overrides in `eth_simulateV1` requests pinned by block hash. Because an unsigned preview may omit the final gas limit and fee settings, the engine uses `validation: false` to measure execution rather than validate the transaction for broadcast. Geth defaults the simulated base fee to zero in this mode. Gas and block-header values can differ at inclusion, so a successful preview guarantees neither identical execution nor a particular fee.

## Testing

Run `yarn test src/features/simulation` for the unit tests. To include the execution tests, start a local Geth dev node in one terminal and run the suite in another:

```sh
geth --dev --http --http.addr 127.0.0.1 --ipcdisable
```

```sh
SIMULATION_GETH_RPC_URL=http://127.0.0.1:8545 yarn test src/features/simulation
```

When changing `ContractReader.sol`, rebuild the [embedded bytecode](./internal/contractReaderBytecode.ts) with `solc 0.8.30`, optimizer enabled (200 runs), EVM target `paris`, and `metadata.bytecodeHash: 'none'`.
