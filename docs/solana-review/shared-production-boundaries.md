# Shared EVM and Solana boundaries

EVM and Solana use one component or function where their behavior is the same. Real chain differences live in narrow data, formatting, storage, signing and execution functions. Shared code must preserve deployed data, exact amounts, and signing and security checks.

## What is shared

| Area                  | Contract                                                                                                                                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wallet balances       | One memoized row and one chain-aware data hook. The Solana selector is inactive for EVM assets, and the EVM lookup is inactive for Solana assets.                                                                                                 |
| Favorites             | One store, record shape and `toggleFavorite(asset)` API. `getSavedFavoriteId` decides whether a token is starred, and `getFavoriteAssets` projects saved favorites onto one chain. Lists pass `isFavorite` to rows; `CoinRow` does not subscribe. |
| Swap and funding rows | Swap, funding and deposit lists use `CoinRow`. Discover uses `FastCurrencySelectionRow`.                                                                                                                                                          |
| Search                | Symbol, scam and high-risk filtering are common. Protocol parsers keep native/ERC-20 and native/SPL identity and precision validation.                                                                                                            |

## Asset types

`RainbowToken` is the input to favorites and `CoinRow`. `Asset`, `Token` and `ParsedAddressAsset` carry `SupportedAssetAddress` / `SupportedChainId`. `SwappableAsset` extends `ParsedAddressAsset`, so it inherits those fields instead of redeclaring them. The separate transaction `ParsedAsset` inherits them from `RainbowToken`.

`chainId` identifies the network; the legacy string `network` is optional on token metadata. New code uses `mainnetAddress`. Persisted `mainnet_address` records still resolve to the same favorite without a migration.

EVM-only search and worklet models, claimables, positions and EVM parsers keep narrow EVM contracts. Raw backend and generated DTOs remain wire types, with address assertions at the parsing boundary. Animated color models stay distinct from metadata colors.

## Favorites

- A favorite is saved once, under its Ethereum deployment when the starred asset lists one, and otherwise under the chain it was starred on. Search results for a single network list only that network. Backend `networks` mappings link its other deployments, so a star follows a token across chains.
- Earlier builds could save linked deployments separately. Lists show one row for them, and removing a favorite removes every saved record for that token.
- EVM addresses are normalized to lowercase. Solana addresses are case-sensitive and are never changed.
- A successful refresh replaces the saved metadata. A failed fetch keeps it, and a favorite removed during a refresh stays removed.

## What stays separate, and why

- EVM RAP execution and SDK route execution use different preparation, signing and status contracts. The pending queue and watcher are shared; protocol clients and onchain parsing are not.
- EVM wallet recovery and backup, and Solana Ed25519 seed derivation and signing, have distinct security and storage contracts.
- Backend EVM and Solana balance responses have different schemas and refresh sources. Shared rows read projections of each store; the stores are not merged.
