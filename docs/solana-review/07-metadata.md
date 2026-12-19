# PR 7: Solana metadata and expanded asset sheets

Base: PR 6, [#7975](https://github.com/rainbow-me/rainbow/pull/7975), `jin/solana-review-6-wallet-switcher`.

Tapping a Solana holding now opens the existing expanded asset sheet. It reads the same metadata GraphQL queries as EVM and displays names, icons, prices, line/candlestick charts, held balance, market fields, description, and social links when available. Existing editing taps still select rows.

## Reading order

1. `FastBalanceCoinRow.tsx` → `ExpandedAssetSheetContext.tsx`: preserve the case-sensitive mint and read the canonical holding through `useWalletAsset`. The balance parser now retains backend decimals and unit price alongside the existing quantity/value.
2. `ExpandedAssetSheetContext.tsx`: subscribe to the viewed Solana holding, retain native SOL identity, and merge external metadata without delaying the first render. Account/currency changes read the matching holding snapshot; there is no additional persisted asset store.
3. `useAdditionalAssetData.ts` and `useChartInfo.ts`: metadata and line-chart queries retain matching cached data during refresh/failure, isolate Solana currency selections, and replace data on successful empty responses. Live quote behavior is described below.
4. `SheetContent.tsx`, `ExpandedAssetSheet.tsx`, `BalanceSection.tsx`, and `AssetContextMenu.tsx`: reuse sections and pin/hide behavior. SPL mint copy and Solscan links retain casing. The shared Buy/Sell footer opens the existing swap flow with the viewed token as output/input. Solana funds count toward the existing Buy ETH fallback, and content reserves the same footer space as EVM. Send, claims, and wallet history remain excluded for Solana. P&L uses the paired Solana address and canonical holding, preserving case-sensitive account/token identities and the shared native/stablecoin eligibility rules. Rainbow token-page sharing remains unavailable because those web pages do not support Solana.

## Price behavior

Solana now uses the same live-token price, percentage-change, market-cap and balance repricing/liquidity-cap behavior as EVM, including the shared candle-price map. Metadata polling and currency-keyed line-chart queries remain available as before.

Known shared limitation, explicitly accepted for this integration: the live-token and candle-price maps retain quotes by token ID without currency identity. Switching USD → EUR can briefly display the old USD number with a EUR label until a matching quote arrives; a failed refresh can prolong this. A shared currency-aware cache/selection fix is deferred. Solana line-chart query keys still include currency and the rendered line resets on currency changes.

## Backend evidence

Read-only production probes on December 1, 2026 used the exact mobile `externalToken`, `tokenMetadata`, `priceChart`, and `marketStats` queries for native SOL, Solana USDC, BONK, and EVM ETH in USD/EUR. All resolved. The three Solana assets returned descriptions/links, converted prices, and 400-point day charts. The platform candle endpoint returned candles for all three, with case-sensitive mints preserved.

At the December 1 probe, Solana market fields returned zero and market-stat summaries were empty. [metadata #632](https://github.com/rainbow-me/metadata/pull/632) was still open at verification; it replaces the old market-data lookup with `GetMarketData`. Existing sheet sections consume those fields when deployed. Nullable launchpad lookups returned errors alongside usable token data for both EVM and Solana; the existing requester preserves that partial data.

## Verification

Automated tests cover normal/editing row taps and EVM parity, immediate sheet display, native identity after metadata hydration, narrow holding subscriptions, account changes, USD → EUR → USD, failed refreshes, successful empty responses, shared live/candle pricing, and exclusion of EVM-wallet P&L requests. P&L regressions cover paired-wallet selection, case sensitivity, holding changes, sold-out holdings, unrelated balances, cached account selections, missing paired accounts, failed refreshes, successful empty responses, pill navigation, and own-versus-other-holder sheet valuation. The existing Solana balance/store/swap suites are included.

No simulator screenshots, native gestures, device signing, or funded transactions were verified for this layer. Keep the PR draft until native sheet checks pass.

Manual check: with Solana enabled and cached SOL/SPL holdings, open each row, switch chart modes/timeframes and currency, inspect metadata, copy an SPL mint, open Solscan, and pin/hide/unhide. Repeat an EVM row to verify its actions remain present.

## Buy/Sell and remaining parity differences — December 19

The shared footer renders for both networks. Owned SOL/SPL tokens get Buy and Sell; an unowned token gets Buy when funds are available. The existing remote swap flag, supported-network check and testnet behavior are retained. The existing swap button preserves the selected mint and side; the shared swap provider resolves its current holding. Send remains hidden for Solana.

Current parity status:

- Wallet History remains excluded: its backend interactions service rejects the Solana network. History and Rainbow token-page Share are tracked in [APP-4270](https://linear.app/rainbow/issue/APP-4270/support-solana-token-history-and-share-in-the-expanded-asset-sheet). The Solana token web page currently returns 404.
- Claims remain excluded by product decision; they are not part of the follow-up.
- P&L now renders for eligible held and sold-out Solana tokens. The pill and detail sheet use the paired Solana wallet/holding; other holders use their indexed Codex balance. Solana addresses do not enter Ethereum ENS resolution.
- Live price, market-cap and balance updates match EVM, including its existing currency-switch limitation. Pin/hide, SPL mint copy and Solscan remain shared actions; native assets omit mint copy/explorer actions on both networks.

Chart modes, token classification/details, descriptions/social links, market-stat sections and Top Holders have no additional sheet-level Solana exclusion. Their visibility still depends on feature flags and returned data. Top Holders' ENS name enrichment is EVM-specific and catches unsupported-address failures; live Solana holder data and downstream holder-detail behavior were not verified in this change. Bridge is commented out for both networks.

The rendered-sheet regression covers SOL, wrapped SOL, a case-sensitive SPL mint, Buy/Sell destination parameters, EVM Send preservation, footer spacing, a Solana-only wallet, disappearance/return of its funds and existing trading gates. It does not sign or submit transactions.

December 19 parity probes: production Codex `filterTokenWallets` returned all seven trade/holding fields used by P&L for a BONK trader; `GetCurrentPrices` returned SOL, wrapped SOL and BONK price/market-cap/liquidity-cap fields in USD and EUR. These are data-contract checks, not funded execution.
