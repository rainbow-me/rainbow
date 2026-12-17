# Shared production paths — December 8, 2026

Jin explicitly authorized updating existing production code to remove artificial EVM/Solana separation. Prefer one component/function for the same behavior; put real chain differences in narrow functions. Preserve deployed data, exact amounts, signing/security checks and feature activation. This replaces the earlier additive-only constraint, not the requirement to verify production behavior.

## Changes across the stack

| Area                              | Shared contract and implementation                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wallet balances (#7960)           | One memoized row and chain-aware data hook. EVM lookup is disabled for Solana; the Solana selector is inactive for EVM. Both retain editing, amount/fiat formatting and missing-value behavior.                                                                                                                                                                                                                      |
| Favorites (#7984)                 | One `toggleFavorite(asset)` signature, record shape, store, membership hook and deployment projection. EVM canonical identity/metadata loading and Solana case-sensitive metadata handling are internal branches. Existing production keys and records remain valid. Successful refreshes replace deployment mappings; failed fetches preserve cached records, and removing a favorite during refresh stays removed. |
| Swap/funding rows (#7984 → #7963) | All lists render CoinRow directly. No CoinRowView, SolanaSwapTokenRow, interchangeable actions slot or externally supplied favorite callback. Chain-specific SDK descriptors are converted in `data/swapAsset.ts`.                                                                                                                                                                                                   |
| Search (#7984 → #7963)            | Common response section, symbol, scam and high-risk filtering. Protocol parsers retain native/ERC-20 versus native/SPL identity and precision validation.                                                                                                                                                                                                                                                            |
| Controllers, activity and icons   | Existing shared input/keypad/navigation/execution hooks, pending watcher, transaction list, network icon and amount guards remain the common paths. Their existing regression suites run with these changes.                                                                                                                                                                                                         |

## Shared asset types

`RainbowToken` is the input to favorites and CoinRow; `FavoriteAsset` is removed. `Asset`, `Token`, `ParsedAddressAsset` and transaction `ParsedAsset` carry `SupportedAssetAddress` / `SupportedChainId`, so `SwappableAsset` inherits those fields instead of redeclaring them. SDK descriptors convert to `RainbowToken` with the existing address-and-chain `uniqueId`.

`chainId` identifies the network; the legacy string `network` is optional on token metadata. Favorites refresh groups by chain ID. New consumers use `mainnetAddress`; existing persisted `mainnet_address` records still resolve to the same canonical favorite without a migration.

EVM-only search/worklet models, claimables, positions and EVM parsers retain narrow EVM contracts. Raw backend/generated DTOs remain wire types, with address assertions at existing parsing boundaries. Animated color models remain distinct from metadata colors.

## Retained boundaries and reasons

- Shared swap presentation and runtime context belong to #7985; SDK provider integration belongs to #7963. Fields, icons, slider and keypad read the common context directly. Only the active controller mounts, while raw EVM quote/gas/RAP and SDK review/execution contracts stay separate. The SDK picker remains a separate screen; ordinary layout props and explicit fee/review data remain where the flows differ.
- EVM RAP/v1 execution and SDK route/v2 execution use different preparation, signing and status contracts. The queue/watcher is shared; protocol clients and onchain parsing stay explicit. This work does not migrate EVM execution onto the preview SDK.
- EVM wallet recovery/backup and Solana Ed25519 seed derivation/signing have distinct security and storage contracts. The merged wallet work remains intact. No keychain overwrite protection or buffer cleanup is removed.
- Backend EVM and Solana balance responses have different schemas and refresh sources. A shared row consumes their projections; the authoritative stores are not duplicated or merged into a lossy schema.

## Behavior and release limits

The existing EVM picker projects a canonical favorite onto its selected chain. The combined picker expands saved favorites into their known supported deployments, so Base ETH and Ethereum ETH can both be selectable without inventing separate persisted favorites. Tapping a row passes that deployment unchanged. EVM and Solana favorites both load and refresh metadata through the shared metadata endpoint, using their chain IDs.

Automated checks cover save/remove, casing, native identities, mixed persistence/rehydration, Base deployment projection, differing per-chain decimals, failed metadata loading, concurrent refresh/removal, shared row selection, wallet editing and inactive lookups, search filtering and the existing controllers/execution. Record the checked SHA in PR validation; these checks do not prove native interactions or funded settlement.

The live [Solana transaction test matrix](https://app.notion.com/p/42bb001b85b481648a9fe8775a430b0b), read December 8, still records all 108 planned cases as Not run. Release work still includes native gesture/visual checks, physical-device signing and funded outcomes, verifying supported sponsorship modes/routes, the preview SDK/service setup, and the agreed missing backend Solana history/expanded-sheet functionality. No remote flags, deployments, wallet imports or funds were changed by this refactor.
