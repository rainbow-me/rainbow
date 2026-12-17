# Shared assets, favorites and token rows

[PR #7984](https://github.com/rainbow-me/rainbow/pull/7984) follows [token identity and color fixes #8006](https://github.com/rainbow-me/rainbow/pull/8006), after [shared networks #7987](https://github.com/rainbow-me/rainbow/pull/7987). It owns shared asset data, favorites, search filtering, color metadata, balance selectors and CoinRow. [PR #7985](https://github.com/rainbow-me/rainbow/pull/7985) owns swap presentation, controllers and their common runtime context.

## Reading order (15–20 minutes)

1. `src/resources/favorites.ts`: trace `toggleFavorite(asset)`, canonical EVM identity, case-sensitive Solana identity and per-deployment projection. Successful refreshes replace deployment mappings; failed refreshes preserve cached records, and refreshes do not resurrect removed favorites.
2. `src/__swaps__/screens/Swap/components/CoinRow.tsx`: one component owns the icon, balance text, explorer menu and favorite star. EVM lists pass their existing assets; the SDK picker in #7963 converts its descriptor in a data helper.
3. Shared token-search parsing and asset/color types: verify common filtering while preserving protocol-specific identity, precision and missing-color semantics.
4. `src/resources/assets/assetBalance.ts`: reads the selected account's matching-currency EVM or Solana holdings cache. Its first swap-provider and SDK consumers belong to #7985 and #7963; this layer does not rewire the swap screen.

The existing favorites storage key and production records remain compatible. SDK execution and signing are outside this layer. Review [the stack-wide boundary audit](shared-production-boundaries.md) alongside the code.

## Swap UI ownership

Review #7985 next for `SwapAssetFields`, input/output cards, icons, keypad, slider, navbar, warnings, fees and action buttons, together with `swap-context-contract.ts`, `swap-context.tsx` and the EVM provider. Shared presentation reads `useSwapContext()` directly. The temporary field-state prop contract and icon/slider/keypad View wrappers are absent from the final PR diffs.

The SDK implementation joins the public provider in [#7963](https://github.com/rainbow-me/rainbow/pull/7963), after [SDK execution #7961](https://github.com/rainbow-me/rainbow/pull/7961). Only the active controller mounts. Raw EVM quote/gas/RAP state and SDK review/execution state retain their distinct contracts; ordinary layout props remain.

## Verification limits

Check favorites persistence/projection, shared search filtering and balance subscriptions in #7984. Check input/output selection, keypad, slider, Max, review, fees and cancellation in #7985 and #7963. Automated checks do not establish native animation or funded transaction behavior; use the [canonical Solana transaction matrix](https://app.notion.com/p/42bb001b85b481648a9fe8775a430b0b) for current manual results.
