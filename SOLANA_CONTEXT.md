# Rainbow Solana session handoff

Start here when continuing the Solana project. This is the entry point to the current implementation, decisions, review stack and historical proposals; it is not a replacement for checking current code and PR discussions.

## Current direction — December 8, 2026

Jin explicitly loosened the earlier additive-only production-code constraint. Prefer one shared function/component and update EVM callers when needed; handle actual chain differences inside narrow data/domain functions. Preserve production data and EVM behavior, but do not keep duplicate components or overloads just to avoid production changes. This supersedes older isolation guidance below.

The current stack is #7960 → #7984 → #7985 → #7961 → #7963; wallet #7959 is merged. Shared favorites use one asset-object API and existing persistence. One CoinRow renders EVM and Solana; wallet balance rows share data selection and rendering. Token-search filtering is shared. SDK signing, EVM RAP execution, and provider/worklet adapters remain separate where their contracts differ. See [the boundary audit](docs/solana-review/shared-production-boundaries.md) for what changed and why retained boundaries exist.

Older notes about SOL/USDC/BONK defaults, CoinRowView, SolanaSwapTokenRow and separate favorite overloads are superseded. Default placeholders and the native SOL custom image branch were removed. The shared Notion transaction matrix still records funded cases as Not run; refactor/unit checks do not establish release readiness.

## Working checkout

The full stack is in `/Users/jin/rainbow_studio/frontend/rainbow-worktrees/solana-review-stack`, on `jin/solana-review-5-swap-flow`. The December 1, 2026 context check observed code revision `71c5eb954199b294c598aec3ff2a635eeaebe464`; this is an orientation snapshot, not a claim that new tests were run at that revision. Verify current HEAD and remote PR heads before working.

The older `solana-derivation-simulator` checkout is not the current full-stack reference. The canonical mobile repository is `/Users/jin/rainbow_studio/frontend/rainbow`.

## Read in order

1. [Global working preferences](/Users/jin/.codex/AGENTS.md) and this checkout's [AGENTS.md](AGENTS.md). The global instructions cover established-pattern reuse, backend contracts, authoritative state, narrow subscriptions, exact arithmetic, meaningful verification and isolated task setup.
2. [Review stack index](docs/solana-review/README.md), followed by its four guides: [wallet](docs/solana-review/01-wallet.md), [balances](docs/solana-review/02-balances.md), [shared boundaries](docs/solana-review/shared-production-boundaries.md), and [swap flow](docs/solana-review/05-swap-flow.md). SDK execution is described in [PR #8012](https://github.com/rainbow-me/rainbow/pull/8012).
3. [Manual test plan](docs/solana-swap-test-plan.md) and [recorded results](docs/solana-swap-test-results.csv). Separate automated tests, simulator checks, device authentication and actual funded settlement; do not present old results as verification of new revisions.
4. [Historical findings](/Users/jin/rainbow_studio/chats/solana-wallet-abstraction/findings.html) and [Markdown findings](/Users/jin/rainbow_studio/chats/solana-wallet-abstraction/findings.md), including the external resources listed there. These contain superseded proposals. The adjacent `types.proposed.ts` and `types.ts.patch` are historical artifacts, not patches to apply automatically.
5. Current GitHub PR descriptions, diffs and review discussions. Some review-index links pin older commits; use current code to resolve discrepancies and distinguish implemented decisions from proposals.

## Review stack

| Layer                                 | PR                                                       | Branch                             |
| ------------------------------------- | -------------------------------------------------------- | ---------------------------------- |
| Wallet enablement                     | [#7959](https://github.com/rainbow-me/rainbow/pull/7959) | `jin/solana-review-1-wallet`       |
| Balances, metadata and network badges | [#7960](https://github.com/rainbow-me/rainbow/pull/7960) | `jin/solana-review-2-balances`     |
| SDK execution                         | [#7961](https://github.com/rainbow-me/rainbow/pull/7961) | `jin/solana-review-3-execution`    |
| Shared swap presentation              | [#7962](https://github.com/rainbow-me/rainbow/pull/7962) | `jin/solana-review-4-presentation` |
| Solana swap flow and token search     | [#7963](https://github.com/rainbow-me/rainbow/pull/7963) | `jin/solana-review-5-swap-flow`    |

Check current merge/base status rather than assuming these PRs remain open. Put changes in the owning layer and propagate to descendants when authorized. Jin has authorized committing and propagating changes during this ongoing Solana work; preserve unrelated edits and concurrent work.

## Decisions to preserve

- One mnemonic subaccount can have both EVM and Solana addresses, with combined holdings under the existing selected account. Users do not switch to a separate Solana wallet. The MVP enables Solana through Developer Settings and stores supplemental associations alongside the existing wallet model.
- Keep existing production wallet/keychain paths intact where possible. Solana uses separate key records to avoid existing EVM backup assumptions. Current records encode a 32-byte Ed25519 signing seed as Base58, not the older Base64 proposal. Derivation is `m/44'/501'/<accountIndex>'/0'`; the mnemonic remains the recovery source.
- General wallet addresses and the keychain contract use raw addresses, not CAIP-10. Solana mint/address casing must be preserved. Current balance IDs use `address_chainId`, with Solana chain ID `1399811149`; CAIP identifiers remain appropriate at API boundaries.
- Reuse EVM presentation and behavior, including loading, missing prices, caching, persistence, editing and numeric helpers. Keep Solana behind its feature flag. Avoid new UI, speculative fallback layers, duplicate state or compatibility code for superseded unshipped Solana data without a concrete requirement. Preserve production-data compatibility and security boundaries.
- Minimize rerenders with indexed assets and narrow selectors. Follow the current balance guide/code rather than earlier separate-row or list-rebuilding proposals. Broader wallet-descriptor/discriminated-union designs in findings are not all implemented or required for this MVP.

## Recent integration context

PR5 supports backend Solana token search and trading searched tokens, beyond SOL/USDC/BONK. Those three remain hardcoded empty-query defaults. Search discovery does not guarantee a provider quote. Preserve mint casing and complete address paste; use the existing image proxy.

The EVM default list comes through Arc at `https://token-search.rainbow.me/v3/tokens/{chainId}/?list=verifiedAssets`. Local Arc code shows its existing updater fetching `https://tokens.p.rainbow.me/v2/tokens/core`, partitioning verified tokens and caching them in KV every three minutes. This is different from the new `/v1/search/Search` endpoint. Adding backend-configured Solana defaults through that pipeline was discussed, not implemented; Arc chain support and mobile consumption would also need changes. Inspect the backend contract before deciding where defaults belong.

The dedicated Solana swap flow uses the unpatched SDK bundle `0.5.0-solana.b9edb57`, built from Christian's SDK revision `b9edb57d97affd8633ab0cf0d25f044957f59b76`. Upstream v3.2 permit support and fee-payer checks replace our permit workaround and source-fee patch. Full sponsorship is required, now including Solana source network fees; token swaps need no SOL fee reserve and sponsored Max uses the full balance. Fee display follows the verified `review.gasless` result. Wallet-paid network fee estimation/signing checks remain conditional for future unsponsored flows; there is no automatic user-paid fallback or new mode selector. The flow does not require Meteorology.

PR5 includes a shared `useMeteorology` supported-chain polling guard, introduced as `2900a150f` (hash may change after restacking). Its regression tests reproduced unsupported-chain polling before the fix. Datadog showed `/meteorology/v1/gas/solana` errors at roughly 12-second intervals, but the originating device/UI selection was not established. The guard was checked with 43 focused tests, TypeScript, lint and dependency checks at that revision; live request cessation was not verified by this session.

## Starting the next session

Inspect branch, HEAD and working-tree changes before editing. At the context check, `AGENTS.md` and `ios/Podfile.lock` already had unrelated local changes; preserve them. Do not reset another session's branch, overwrite environment files, kill shared Metro processes or reuse its simulator without checking ownership.

For new implementation tasks, follow [start-rainbow-task](/Users/jin/.codex/skills/start-rainbow-task/SKILL.md); reuse an existing worktree belonging to the same task where appropriate. Canonical backend repositories are under `/Users/jin/rainbow_studio/backend`; Arc is `/Users/jin/rainbow_studio/middleware/arc`; BX is `/Users/jin/rainbow_studio/frontend/browser-extension`.

If asked only to regain context, summarize current architecture, outstanding work and documentation/code discrepancies before changing code. If given an implementation task, use these references and continue within its authorized scope. This handoff does not grant permission to spend funds, deploy services or send messages to teammates.

## December 1 SDK integration verification

Execution-layer commit `03a24adc8d` upgrades the SDK; the presentation and swap-flow descendants are restacked. At full-stack code revision `b64924cd45`, 382 Solana/wallet/EVM swap tests and TypeScript passed. The exact SDK source passed 642 gateway tests and 33 managed-execution/preflight tests. A synthetic Base USDC → BONK quote against the configured v2 gateway returned full sponsorship and two typed-data wallet steps. A synthetic Solana-source quote failed transaction simulation; no wallet signature or funded submission was performed. This worktree's ignored relay settings were copied from the existing Solana MVP environment after the inherited older gateway returned HTTP 404. Restart/rebuild the runtime to consume changed environment and bundle; native runtime has not been reverified.

## Execution/UI split cleanup

PR3 now owns the final token-descriptor execution API and its lifecycle tests. Fixed test routes (`prepareMvpTrade`, `mvpRoutes.ts`) are removed; test assets live under `core/__fixtures__`. PR4 remains shared presentation only. PR5 adds search, `core/defaultSwapAssets.ts` and UI wiring without rewriting execution. The developer “Refresh Solana balances” RPC alert is removed; wallet pull-to-refresh already refreshes the backend balance store. SOL/USDC/BONK remain empty-query swap defaults, not wallet balance fixtures.

## Shared v2 pending queue

The December 3 follow-up replaces the single Solana execution slot with the existing per-account pending queue and shared watcher. V1 records keep the v1 relay client; v2 records carry an explicit marker and use the separate v2 client. `SUBMISSION_UNCERTAIN` behaves like pending and does not block other swaps. Jin chose to keep the shared queue’s existing persistence delay; immediate EVM persistence remains deferred to APP-4241. A force-close before the delayed write can lose the newest record.

Jin confirmed the backend will not support Solana transaction-by-hash or transaction-history endpoints in this milestone. V2 resolution skips those endpoints and retains confirmed local activity with onchain evidence; EVM source-only history must not replace a complete local crosschain swap. Relay status does not include actual received amounts. See the execution guide for the implementation boundary and the swap-flow guide for submission behavior.
