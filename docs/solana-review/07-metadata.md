# PR 7: Solana metadata and expanded asset sheets

Base: PR 6, [#7975](https://github.com/rainbow-me/rainbow/pull/7975), `jin/solana-review-6-wallet-switcher` at `4b0fa25c1d660d9aa94d8b277bf86a8963b807e3`.

Tapping a Solana holding now opens the existing expanded asset sheet. It reads the same metadata GraphQL queries as EVM and displays names, icons, prices, line/candlestick charts, held balance, market fields, description, and social links when available. Existing editing taps still select rows.

## Reading order

1. `FastBalanceCoinRow.tsx` → `features/solana/ui/solanaSheetAsset.ts`: preserve the case-sensitive mint and adapt the canonical holding. The balance parser now retains backend decimals and unit price alongside the existing quantity/value.
2. `ExpandedAssetSheetContext.tsx`: subscribe to the viewed Solana holding, retain native SOL identity, and merge external metadata without delaying the first render. Account/currency changes read the matching holding snapshot; there is no additional persisted asset store.
3. `useAdditionalAssetData.ts`, `useChartInfo.ts`, and the chart price selectors: retain matching cached data during refresh/failure, avoid carrying data between Solana currency selections, and replace data on successful empty responses.
4. `SheetContent.tsx`, `ExpandedAssetSheet.tsx`, `BalanceSection.tsx`, and `AssetContextMenu.tsx`: reuse sections and pin/hide behavior. SPL mint copy and Solscan links retain casing. The existing EVM send/swap footer, claims, wallet history, and P&L are not mounted for Solana. Wallet P&L requests cannot send an EVM account address for a Solana token. Rainbow token-page sharing remains unavailable because those web pages do not support Solana.

## Price behavior

Solana price labels use the existing metadata polling (30 seconds) and the current currency's candle-query snapshot. The legacy live-token and candle-price maps are not keyed by currency, so reading them would temporarily pair old USD values with EUR labels. This integration leaves EVM consumers and caches unchanged. Solana line-chart cache keys include currency and its rendered line resets on currency changes.

## Backend evidence

Read-only production probes on December 1, 2026 used the exact mobile `externalToken`, `tokenMetadata`, `priceChart`, and `marketStats` queries for native SOL, Solana USDC, BONK, and EVM ETH in USD/EUR. All resolved. The three Solana assets returned descriptions/links, converted prices, and 400-point day charts. The platform candle endpoint returned candles for all three, with case-sensitive mints preserved.

Solana market fields currently return zero and market-stat summaries are empty. [metadata #632](https://github.com/rainbow-me/metadata/pull/632) was still open at verification; it replaces the old market-data lookup with `GetMarketData`. Existing sheet sections consume those fields when deployed. Nullable launchpad lookups returned errors alongside usable token data for both EVM and Solana; the existing requester preserves that partial data.

## Verification

Automated tests cover normal/editing row taps and EVM parity, immediate sheet display, native identity after metadata hydration, narrow holding subscriptions, account changes, USD → EUR → USD, failed refreshes, successful empty responses, currency-matching candle prices, and exclusion of EVM-wallet P&L requests. The existing Solana balance/store/swap suites are included.

No simulator screenshots, native gestures, device signing, or funded transactions were verified for this layer. Keep the PR draft until native sheet checks pass.

Manual check: with Solana enabled and cached SOL/SPL holdings, open each row, switch chart modes/timeframes and currency, inspect metadata, copy an SPL mint, open Solscan, and pin/hide/unhide. Repeat an EVM row to verify its actions remain present.
