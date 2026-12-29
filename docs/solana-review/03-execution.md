# Prepare and execute Solana swaps

[PR #8012](https://github.com/rainbow-me/rainbow/pull/8012) follows [shared controller extraction #8011](https://github.com/rainbow-me/rainbow/pull/8011) and precedes [SDK UI integration #8013](https://github.com/rainbow-me/rainbow/pull/8013).

Start at `src/features/solana/data/mvpTrades.ts` (2 minutes): trace `prepareSwapTrade` to `executeMvpTrade` and its entry in the shared pending-transactions queue.

This layer adds execution services and tests, without exposing swap controls. Existing EVM SDK version from develop stays unchanged; the Solana preview has a separate package alias and transient cache. Wallet source validation remains authoritative.

## Reading order (25–35 minutes)

1. `loadSolanaSigner.ts` authenticates and limits signer lifetime/cluster; its added lifecycle test covers signature, account changes and capability expiry.
2. `swap.ts` and `swapTypes.ts` define the final selected-token descriptor API, minimum output and quote expiry checks. Execution accepts native assets and tokens on either side of EVM and Solana routes, using the SDK RouteAsset types; it has no token catalog or fixed test-route API. Test assets live in `core/__fixtures__/swapAssets.ts`; the final layer supplies search results and empty-query defaults.
3. `mvpSdk.ts` isolates preview configuration/cache, copies the user's Smart Wallet setting into the preview SDK before each EVM quote, and retains bounded prepared messages for fee estimation; read configuration tests.
4. `mvpTrades.ts` handles funds checks, exact prepared-object submission, sponsorship, source fees and uncertain outcomes; read its tests before reviewing success/error paths.
5. `package.json`, `yarn.lock`, Metro and the preview tarball establish the build boundary. The preview bundle is built from Christian's `@christian/solana` revision `b9edb57d97affd8633ab0cf0d25f044957f59b76` ([SDK PR #14](https://github.com/rainbow-me/sdk/pull/14)), with package version `0.5.0-solana.b9edb57`. No SDK source patches are applied: upstream v3.2 permits and fee-payer checks supersede our diagnostic permit patch and source-fee guard.

## Runtime configuration and limits

Internal mainnet testing uses `RAINBOW_RELAY_URL`, `RAINBOW_RELAY_API_KEY`, and `RAINBOW_RELAY_QUOTE_SIGNER` for Christian's Cloudflare v2 relay. Do not commit their values. Solana reads and SDK execution use the authenticated RPC URL from the shared backend network store; the temporary public endpoint is removed. Missing/internal Solana metadata stops RPC-dependent operations before signing. The preview package still requires review before broader rollout. The app currently requires full sponsorship, including Solana source network fees. Fee display and signing checks use the verified SDK `review.gasless` result; wallet-paid fee calculation remains available for future unsponsored flows, but the app does not silently fall back. Sponsored Max uses the full balance and token swaps do not require a SOL fee reserve. No network service is deployed by this stack.

Native bundle verification, device authentication, service availability and funded swaps are not established by unit tests.

## Changed-file inventory

- `metro.config.js`
- `package.json`
- `rainbow-me-sdk-0.5.0-solana.b9edb57.tgz`
- `src/features/solana/core/__fixtures__/swapAssets.ts`
- `src/features/solana/core/swap.test.ts`
- `src/features/solana/core/swap.ts`
- `src/features/solana/data/mvpSdk.test.ts`
- `src/features/solana/data/mvpSdkSmartWallet.test.ts`
- `src/features/solana/data/mvpSdk.ts`
- `src/features/solana/data/mvpTrades.test.ts`
- `src/features/solana/data/mvpTrades.ts`
- `src/features/solana/data/relayTransaction.test.ts`
- `src/features/solana/data/solanaRpc.test.ts`
- `src/features/solana/data/solanaRpc.ts`
- `src/features/solana/data/swapTypes.ts`
- `src/features/wallet/data/loadSolanaSigner.ts`
- `src/features/wallet/data/solanaWallet.test.ts`
- `yarn.lock`

The shared-queue integration below also belongs to this layer.

Descriptor-split validation: 165 wallet/balances/execution tests pass against the isolated PR3 tree. Persistence, recovery, signing and submission tests now call `prepareSwapTrade`; fixed-dollar and fixed-route-only tests are removed with their unused APIs. The full stack passes 347 Solana/wallet/EVM swap tests, changed-file ESLint and dependency checks. TypeScript is blocked by the existing ignored `src/config/debug.ts` missing `sportsApiBaseUrl`; native and funded-swap checks were not run.

## Shared pending transactions

V2 executions use the existing per-account pending queue and round-robin watcher, with one record per execution. `data/pendingTransactions.ts` creates the shared transaction before dispatch; `relayTransaction.ts` maps v2 status and preserves EVM hashes and case-sensitive Solana signatures. `relayService.ts` supplies a lazy v2 client for recovery without unlocking a wallet. Legacy records continue using the v1 client: the pinned v2 relay codec does not read v1 execution records.

`SUBMISSION_UNCERTAIN` remains pending metadata, with no global lock on new swaps. Duplicate submission of the same prepared execution remains blocked. The queue keeps its existing persistence delay, by Jin's choice; this supersedes the earlier immediate-persistence single-slot store. Force-closing before the delayed write can lose the newest record. No migration is added for superseded, unshipped Solana state.

The backend does not yet support Solana transaction-by-hash or transaction-history endpoints. V2 status resolution therefore makes no history requests, including for EVM-to-Solana and Solana-to-EVM routes. Confirmed local swaps with onchain evidence remain visible even if EVM history indexes only their source hash. Actual received amounts are unavailable from relay status, so finished swaps show the submitted exact input and an unavailable (—) received amount until Solana history is supported ([APP-4247](https://linear.app/rainbow/issue/APP-4247)). Records go through the same `convertNewTransactionToRainbowTransaction` as EVM transactions; `applyRelayV2Status` sets the confirmed amounts. A confirmed swap stays in Activity even if the relay reported no source hash. Solana balances refresh on confirmation for the selected paired account on either side of the route; EVM source and destination assets use the existing EVM asset-update flow. EVM providers, balances, contracts and queued metadata follow the selected chain; output recipients use the paired address for the destination chain.

Tests cover multiple executions, account isolation, delayed persistence/recovery, stale responses, v1/v2 routing, shared toasts, endpoint exclusion and source-only history. Simulator restart recovery and funded settlement require manual verification.

## Preview bundle provenance

Build the pinned SDK revision with Node 22.17.0 and its dependencies: `yarn build`. Set only the packaging metadata to version `0.5.0-solana.b9edb57` and `gitHead` to the full revision above, then run `npm pack --ignore-scripts`. The package keeps its upstream name and is installed under the existing `@rainbow-me/solana-sdk` alias; the production `@rainbow-me/sdk` remains at 0.4.2. The relay worker must run compatible v3.2 permit and Solana sponsorship code; this mobile change does not deploy it.

The current Solana swap path uses HTTP RPC for SOL/token balances, fee estimates and SDK cluster/block-height checks. Signed swap approvals go through the relay, and confirmation uses relay status polling. This path does not call RPC `sendTransaction` or add standalone SOL transfers, websocket subscriptions or JSON-RPC batches. Switching the read client therefore does not validate the proxy's direct-send endpoint.
