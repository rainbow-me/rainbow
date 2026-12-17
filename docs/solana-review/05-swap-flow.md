# Use the normal swap screen for Solana

[PR #7963](https://github.com/rainbow-me/rainbow/pull/7963), based on SDK execution #7961, which follows shared presentation #7984 and controller extraction #7985. Start at `src/__swaps__/screens/Swap/Swap.tsx`: an enabled Solana selection chooses SolanaSwapFlow. Both screen adapters use the shared input, keypad, navigation and submission hooks; the existing EVM provider retains its quote, gas and RAP adapters.

Inputs and outputs can be EVM native assets, ERC-20s, native SOL or Solana tokens. Selecting a Solana output preserves the existing EVM input and amount; the enabled flow can subsequently select either ecosystem on either side. Solana choices come from token search; there are no hardcoded SOL/USDC/BONK defaults or automatic output choices. Selecting a Solana input preserves an existing EVM output; otherwise the output picker opens. Saved Solana favorites and owned EVM assets remain available with an empty query; the enabled output picker also includes each known EVM deployment of saved favorites. Developer Settings retains account enablement only; the shared pending-transaction watcher handles execution status, and all swaps start in the normal swap flow.

## Reading order (20–30 minutes)

1. `features/token-search/data/tokenSearch.ts` and `features/solana/core/tokenSearch.ts`: shared endpoint CAIP-2 parameters, mainnet mint parsing, decimals, native SOL versus WSOL, verification and duplicate filtering. Existing EVM parameters remain unchanged.
2. `features/solana/data/solanaTokenSearchStore.ts`, `ui/useSolanaSwapOptions.ts` and `ui/SolanaSwapOptions.tsx`: feature/account gating, separate input/output queries and held-token input filtering. EVM input search lowercases text, so Solana retains its own original input query.
3. `features/solana/ui/SolanaSwapTokenPicker.tsx`, the shared `CoinRow.tsx` and `SolanaSwapControls.tsx`: reuse the shared search field, coin row, amount controls and proxied icon component. All tokens, including native SOL, use `RainbowCoinIcon` with backend metadata and its ordinary fallback. Solana-enabled Paste accepts 44 characters; the existing EVM default remains 42.
4. `features/solana/data/swapSelection.ts`: existing selections and search results supply the selected token descriptors already supported by the execution layer. Execution behavior in `swap.ts`, `swapTypes.ts` and `mvpTrades.ts` is unchanged from PR3; EVM token descriptors also retain their mainnet address for the existing favorites identity. Check that selection preserves mint casing and decimals. Wallet pull-to-refresh uses the backend balances store; the separate hardcoded developer balance alert is removed.
5. `features/solana/ui/useSolanaSwapController.ts`, `SolanaSwapFlow.tsx` and adjacent tests: the SDK adapter supplies preparation and execution to the shared controller hooks. The screen renders derived controller state, without separate quote timers or keypad/slider state. Check stale-quote disposal, expiry, review/signing and return to the wallet after submission. The shared queue/watcher owns pending recovery, status toasts and balance refresh; a pending or uncertain execution does not lock new swaps. Follow the [manual test matrix](../solana-swap-test-plan.md) for native and settlement checks.

Paths above are relative to `src/`. Shared search-field changes are in `src/components/token-search/{SearchInput,SearchInputButton}.tsx` and the swap adapter `src/__swaps__/screens/Swap/components/SearchInput.tsx`. Tests sit beside changed modules, including clipboard-length and arbitrary-token SDK execution coverage.

## Backend contract

[Kamil’s search update](https://rainbowhaus.slack.com/archives/C0B550KTXJT/p1795780678285899) specifies `chainIds=solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`, with mixed EVM/Solana CAIP-2 filters supported by the same endpoint. Live read-only requests confirmed name/symbol results, mixed-chain responses and Solana metadata. Empty queries returned no results; no local Solana default list is supplied.

The enabled swap flow requests all chains through the shared client and reuses the existing EVM deployment parser alongside the Solana parser. The Solana rows in the original EVM picker still show only Solana results; the enabled flow shows both. The original EVM flow keeps its existing request/parser. Native SOL uses `/native:So11111111111111111111111111111111111111111`; SPL tokens use `/token:<mint>`. WSOL is a separate token. Mint casing is preserved. Unverified tokens may appear; scam/high-risk results are excluded. Search discovery does not guarantee a provider quote, liquidity or token-program support.

## Verification and limits

Descriptor-split validation: 347 Solana/wallet/EVM swap tests pass. PR4’s presentation diff is unchanged, and PR5 has no changes to the execution API or its tests. Changed-file ESLint and dependency checks pass; TypeScript remains blocked by the existing local debug config missing `sportsApiBaseUrl`. The developer balance alert is removed; pull-to-refresh continues to fetch backend balances.

The search update passes 253 tests across 21 files, including existing EVM search coverage, arbitrary token selection/amounts, quote identity and mocked SDK buy/sell execution. Full TypeScript and dependency checks pass. Live endpoint requests were read-only. Native layout/keyboard/gestures, physical-device authentication and funded swaps have not been rerun for this update.

The preview SDK, public RPC, Cloudflare service configuration, SDK route adapter and existing review block remain MVP constraints. Expanded token sheets remain outside this PR. The feature flag does not by itself prove production safety; shared presentation also affects EVM.

Store builds use remote `solana_enabled`; internal builds also honor the existing local override. No remote configuration values changed. Existing internal accounts using old Base64 key records must be re-enabled before signing; current storage uses Base58 without a legacy migration.

## Unsupported gas polling

PR5 also guards the shared `useMeteorology` hook with the existing backend Meteorology supported-chain list. Unsupported chains (including Solana while that service is disabled) do not start or continue automatic fee polling. Caller-disabled queries and the existing Anvil mock remain supported. Fully sponsored routes display Free. The retained wallet-paid path uses `getFeeForMessage` only when the SDK review says source gas is not sponsored.

The native hook regression test switches from Base to Solana and advances the polling timer, removes backend support while mounted, and checks disabled queries and Anvil. The first two cases fail before the guard and pass after it. This confirms the polling mechanism; it does not identify the device behind the earlier production logs.

## Shared-queue submission

After accepted or uncertain submission, the screen returns to the wallet like EVM. Reopening swaps allows a new review while prior executions remain in the shared pending queue. Pre-submission failures keep the screen editable. UI tests cover accepted and uncertain submission plus reopening while another execution is pending. This replaces the screen-owned status poll and single Solana slot.

## Shared controller integration — December 3

The controller boundary refactor is reviewed separately in [PR #7985](https://github.com/rainbow-me/rainbow/pull/7985) and [its guide](controller-boundaries.md). This integration replaces the Solana-specific debounce, quote-refresh loop and amount-control state with `useSwapInputState`, `useSwapNumberPad`, `useSwapNavigation` and `useSwapExecution`.

The adapter keeps canonical SDK preparations on JavaScript and sends only execution identity/expiry and decimal display amounts to worklets. Late or discarded responses release their prepared handle; expiry requires a fresh review. Signing retains the existing account, funds, expiry and pending-queue checks. EVM continues to use RAPs and its existing gas/sponsorship stores. SDK routes remain exact-input with full sponsorship; this change does not enable exact-output, unsupported settings or other sponsorship modes.

SDK slider values are truncated to token decimals using the existing `truncateToDecimals` utility. This preserves whole base units when EVM's display-oriented slider calculation produces a finer fraction, without changing EVM behavior. The old Solana-only keypad and percentage utilities are removed.

The screen's SDK fee/review presentation and route selection remain adapters; this is shared controller behavior, not a wholesale replacement of the EVM provider or a migration off RAPs. Native gesture/visual checks and funded transaction cases in the shared Notion matrix remain unrun.

Automated verification at local code revision `12a0a8148c`: 457 tests across 30 files pass, including a rerun with isolated stores 0.13.4 native/web entry points. ESLint, formatting and dependency checks pass; TypeScript reports only the existing ignored debug-config error (`sportsApiBaseUrl`). Published integration code `5a2d8c9f74` matches the verified changed source except the three pre-existing newer EVM provider `userAssetsActions` lines, preserved verbatim. These are not native or funded-transaction results.

## Favorites and explorer actions — December 6

The existing `favoritedTokens` store now holds EVM and Solana records, keyed by `<address>_<chainId>`. Existing EVM keys and metadata remain compatible. Solana uses `1399811149` and preserves base58 case; native SOL uses its backend native-asset identity, distinct from WSOL. EVM and Solana favorites both load and refresh metadata through the shared metadata endpoint, using their chain IDs. Consumers derive the deployments they support from the same favorites records. No additional store, migration, or hardcoded token list is introduced.

Both asset kinds can be favorited in the SDK picker. The star subscribes to that token's membership. Saved favorites populate the empty-query list; input choices are still filtered by holdings. EVM mainnet/L2 favorite aliasing is retained. Async metadata operations merge with current state so additions and removals during a fetch are preserved. Both chains use the existing favorites refresh and token-cache policy; this does not introduce a periodic refresh timer.

`features/network/utils/blockExplorer.ts` owns network selection and account/token URL construction. EVM explorers still come from the backend registry. Solana uses Solscan (`/account/<address>` and `/token/<mint>`), with the existing numeric chain ID. `ethereumUtils` retains its existing entry points as aliases to the shared helpers. All swap lists use `CoinRow`, which owns the buttons and shared favorite callback in #7984; native assets still have no token-contract action, so native SOL is not misrepresented as WSOL.

## Shared production paths — December 8

The SDK picker uses the same CoinRow as the EVM swap and funding lists. `data/swapAsset.ts` converts SDK descriptors to the row/favorites asset contract; it contains the only descriptor-specific mapping. There is no separate token-row component or favorite signature. `getFavoriteAssets` expands the persisted network mappings, so a saved ETH favorite can offer both Ethereum and Base deployments; selecting one passes that deployment to the swap unchanged.

Search parsers reuse the same section and scam/high-risk filtering. EVM hex-address parsing and Solana base58/mint parsing remain in protocol-specific functions. Provider/worklet adapters and transaction execution retain their distinct contracts; see [the boundary audit](shared-production-boundaries.md).
