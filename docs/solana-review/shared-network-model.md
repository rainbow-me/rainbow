# Shared backend network model

The network store exposes `SupportedBackendNetwork`, the app-owned subset of the previous Viem `Chain` shape, keyed by `SupportedChainId`. Existing display callers keep `name`, `nativeCurrency`, `rpcUrls` and `blockExplorers`. The raw `BackendNetwork` records remain the persisted source; normalized network objects are derived and cached by source-array identity rather than persisted separately. Existing `backendNetworks` storage is readable without a migration; old `backendChains` data is no longer consumed.

Bundled Solana metadata supplies the network name, native SOL/WSOL identities, colors and Solscan details until the backend networks endpoint supplies the record. A backend record takes precedence, including capability flags and internal visibility. Missing RPC and EVM gas configuration remain unavailable; the registry does not invent a Solana RPC endpoint. Solana execution continues using the SDK's own configuration. Bundled badge rendering is unchanged.

All metadata and capability selectors accept/return supported chain IDs. Capability flags are filtered as before. Existing EVM requests, WalletConnect/browser network choices, token launcher and EVM network-picker destinations explicitly select EVM networks. This preserves current EVM request membership and keeps Solana behind its existing feature integration; populating metadata does not enable every consumer for Solana.

`evmNetwork.ts` owns EVM selection and Viem adaptation. Delegation, token launching and the two Polymarket entry points use one `getViemChain` helper. It preserves Ethereum's ENS/Multicall contract configuration. Ethers providers use `getEvmNetwork`, which rejects Solana. EVM RPC proxy-key handling and Anvil overrides are preserved. Native asset comparisons retain EVM case-insensitivity and exact Solana casing.

The network-model PR follows balances (#7960) and precedes shared presentation (#7984). Presentation consumes the central network name, native asset and explorer metadata instead of repeating Solana configuration. SDK picker integration remains in #7963.

Verification covers real store selectors, capability filtering, EVM client configuration, old-cache hydration, failed fetches, backend replacement of bundled metadata, visibility and test-mode Anvil networks. Unit/type/dependency checks are not simulator or funded-transaction validation. Exact revisions and results are recorded in the PR and local validation record.
