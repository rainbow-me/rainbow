# Use the normal swap screen for Solana

[PR #7963](https://github.com/rainbow-me/rainbow/pull/7963), based on SDK execution #7961, which follows shared presentation #7984 and controller extraction #7985. Start at `src/__swaps__/screens/Swap/providers/swap-provider.tsx`: one provider owns selection, inputs, flip, navigation, warnings and confirmation for both EVM and Solana routes. Selecting Solana changes the quote/execution adapter without remounting the provider or creating a second selection store.

The existing `swapsStore` retains complete selected token descriptors. Input/output cards, picker rows, keypad, slider, `SwapBottomPanel`, `ReviewPanel` and the 400ms confirmation gesture are shared. EVM retains its quote API, gas/sponsorship observers, slippage/settings, rewards and RAP execution. SDK routes retain exact-input/full-provider-sponsorship requirements, quote identity/expiry checks, account validation and pending recovery. Solana gas/slippage/settings and rewards remain unsupported. Solana fee values and recipient information appear within the shared review; labels use localization keys. Both execution paths reuse the existing Smart Wallet activation callout. Ordinary EVM swaps retain `useWillExecuteDelegation`; SDK routes derive activation from the prepared wallet program’s `signAuthorization` step. For SDK routes, the shared panel shows it only for a current EVM-input quote requiring activation, never for Solana input. Redundant SDK sponsorship/delegation paragraphs are removed; fee rows retain the existing labels.

## Reading order (20–30 minutes)

1. `__swaps__/screens/Swap/providers/swap-provider.tsx` and `state/swaps/swapsStore.ts`: common selection and interaction state, retained descriptors, route changes and cached balance updates. The provider also coordinates SDK quote invalidation, review reset and refresh after identity/search/review changes or expiry; the SDK hook retains prepared handles, request IDs, expiry validation and signing. The original EVM flip calculation now also serves SDK routes, with SDK amounts truncated to whole token units.
2. `__swaps__/screens/Swap/hooks/useSwapInputState.ts`, `useSwapInputsController.ts` and `features/solana/ui/useSolanaSwapExecution.ts`: common quote timing and stale-response checks, existing EVM adapter, and SDK prepared-handle lifetime/signing. Prepared SDK executions stay on JavaScript; only identity/expiry and display amounts cross into worklets.
3. `__swaps__/screens/Swap/components/SwapBottomPanel.tsx`, `ReviewPanel.tsx` and `SdkSwapGasFee.tsx`: one confirmation/review layout, existing EVM controls, and SDK fee/recipient values. Unknown network gas stays unknown rather than being presented as zero.
4. `__swaps__/screens/Swap/components/SwapScreenDetails.tsx` and `providers/SyncSwapStateAndSharedValues.tsx`: common observers with EVM gas calculations mounted only for EVM routes. Returning from SDK starts with the current selection and clears old quote/gas synchronization state.
5. `__swaps__/screens/Swap/providers/swap-provider.test.tsx` and `components/SwapBottomPanel.test.tsx`: route switching without replacing input state, original EVM execution, retained token metadata, cached balances, stale quotes, expiry, retry, Max, refresh and flip during review, signing locks, shared hold controls and fee display. Existing EVM input lifecycle and execution tests remain in place.

Paths above are relative to `src/`. The canonical manual coverage is [Solana transaction test matrix — swaps and sends](https://app.notion.com/p/42bb001b85b481648a9fe8775a430b0b). Unit tests and bundle compilation do not establish native gesture, authentication or funded settlement results.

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

The adapter keeps canonical SDK preparations on JavaScript and sends only execution identity/expiry and decimal display amounts to worklets. Late or discarded responses release their prepared handle; expiry requires a fresh review. During review, SDK quotes use the same 12-second refresh as EVM, and Max, paste and flip stay available. Each of these leaves the review open and disables confirmation until the new quote arrives. Wallet or Solana address changes close the review. Submission stops the refresh and locks the inputs. Signing retains the existing account, funds, expiry and pending-queue checks. EVM continues to use RAPs and its existing gas/sponsorship stores. SDK routes remain exact-input with full sponsorship; this change does not enable exact-output, unsupported settings or other sponsorship modes.

SDK slider values are truncated to token decimals using the existing `truncateToDecimals` utility. This preserves whole base units when EVM's display-oriented slider calculation produces a finer fraction, without changing EVM behavior. The old Solana-only keypad and percentage utilities are removed.

This historical extraction was followed by the single-provider consolidation described at the top of this guide. RAPs remain the EVM execution path. Native gesture/visual checks and funded transaction cases in the shared Notion matrix remain unrun.

Automated verification at local code revision `12a0a8148c`: 457 tests across 30 files pass, including a rerun with isolated stores 0.13.4 native/web entry points. ESLint, formatting and dependency checks pass; TypeScript reports only the existing ignored debug-config error (`sportsApiBaseUrl`). Published integration code `5a2d8c9f74` matches the verified changed source except the three pre-existing newer EVM provider `userAssetsActions` lines, preserved verbatim. These are not native or funded-transaction results.

## Favorites and explorer actions — December 6

The existing `favoritedTokens` store now holds EVM and Solana records, keyed by `<address>_<chainId>`. Existing EVM keys and metadata remain compatible. Solana uses `1399811149` and preserves base58 case; native SOL uses its backend native-asset identity, distinct from WSOL. EVM and Solana favorites both load and refresh metadata through the shared metadata endpoint, using their chain IDs. Consumers derive the deployments they support from the same favorites records. No additional store, migration, or hardcoded token list is introduced.

Both asset kinds can be favorited in the SDK picker. The star subscribes to that token's membership. Saved favorites populate the empty-query list; input choices are still filtered by holdings. EVM mainnet/L2 favorite aliasing is retained. Async metadata operations merge with current state so additions and removals during a fetch are preserved. Both chains use the existing favorites refresh and token-cache policy; this does not introduce a periodic refresh timer.

`features/network/utils/blockExplorer.ts` owns network selection and account/token URL construction. EVM explorers still come from the backend registry. Solana uses Solscan (`/account/<address>` and `/token/<mint>`), with the existing numeric chain ID. `ethereumUtils` retains its existing entry points as aliases to the shared helpers. All swap lists use `CoinRow`, which owns the buttons and shared favorite callback in #7984; native assets still have no token-contract action, so native SOL is not misrepresented as WSOL.

## Shared production paths — December 8

The SDK picker uses the same CoinRow as the EVM swap and funding lists. `data/swapAsset.ts` converts SDK descriptors to the row/favorites asset contract; it contains the only descriptor-specific mapping. There is no separate token-row component or favorite signature. `getFavoriteAssets` expands the persisted network mappings, so a saved ETH favorite can offer both Ethereum and Base deployments; selecting one passes that deployment to the swap unchanged.

Search parsers reuse the same section and scam/high-risk filtering. EVM hex-address parsing and Solana base58/mint parsing remain in protocol-specific functions. Provider/worklet adapters and transaction execution retain their distinct contracts; see [the boundary audit](shared-production-boundaries.md).
