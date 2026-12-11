# Reuse swap presentation without changing EVM behavior

[PR #7984](https://github.com/rainbow-me/rainbow/pull/7984) follows [balances #7960](https://github.com/rainbow-me/rainbow/pull/7960) and precedes [shared controller extraction #7985](https://github.com/rainbow-me/rainbow/pull/7985).

Start at `CoinRow.tsx` (2 minutes): one component accepts an asset and selection callback for EVM and Solana. The icon, balance text, explorer menu and favorite star stay together. The former CoinRowView and SolanaSwapTokenRow adapters are removed. EVM lists pass their existing assets; the SDK picker converts its descriptor in a data helper.

The shared favorites API is `toggleFavorite(asset)`. It owns casing, canonical EVM identity and metadata loading, Solana metadata storage and membership. There is one store, record shape and selector; network-specific views are derived from the record's deployments. EVM metadata fetching remains inside the function because filtered search results do not guarantee complete mappings. Saving a favorite uses backend deployment mappings. Successful refreshes replace those mappings; failed fetches preserve cached records, and refreshes do not resurrect removed favorites.

This PR now includes these shared production changes, as explicitly requested on December 8, rather than being limited to extraction. Existing production data stays compatible. Review [the stack-wide boundary audit](shared-production-boundaries.md) alongside the code.

## Reading order (20–30 minutes)

1. CoinRow, favorites and GasButton: trace a selected asset through the shared star/menu, persistence and per-network projection; compare EVM before/after behavior.
2. SwapAssetFields and input/output cards: compare before/after layout, balances, amount text and token-selection handlers.
3. SwapNumberPad, SwapSlider, SwapNavbar and SwapWarning: verify the EVM wrappers pass the same state/actions and maintain worklet boundaries.
4. SwapActionButton, text fallback, SwapInput and useSwapInputStyles: check narrowed prop contracts and handler forwarding. The only existing EVM hold-progress caller, SwapBottomPanel, passes `internalSelectedOutputAsset`, the same value previously read inside HoldProgress.

Manual EVM checks: input/output selection, keypad and slider, Max, quote loading, Review/hold-to-swap alignment, paid/free fees and cancellation. Run with Solana disabled and compare light/dark modes. These visual checks remain required before marking this draft ready.

## Changed-file inventory

- `src/__swaps__/screens/Swap/components/CoinRow.tsx`
- `src/__swaps__/screens/Swap/components/GasButton.tsx`
- `src/__swaps__/screens/Swap/components/SwapActionButton.tsx`
- `src/__swaps__/screens/Swap/components/SwapAssetFields.tsx`
- `src/__swaps__/screens/Swap/components/SwapCoinIconTextFallback.tsx`
- `src/__swaps__/screens/Swap/components/SwapInput.tsx`
- `src/__swaps__/screens/Swap/components/SwapInputAsset.tsx`
- `src/__swaps__/screens/Swap/components/SwapNavbar.tsx`
- `src/__swaps__/screens/Swap/components/SwapNumberPad.tsx`
- `src/__swaps__/screens/Swap/components/SwapOutputAsset.tsx`
- `src/__swaps__/screens/Swap/components/SwapSlider.tsx`
- `src/__swaps__/screens/Swap/components/SwapWarning.tsx`
- `src/__swaps__/screens/Swap/hooks/useSwapInputStyles.ts`

Shared row tests and `features/network/utils/blockExplorer.ts` also belong to this layer. Existing `ethereumUtils` explorer entry points delegate to the shared helper. The existing storage key and EVM canonical identity remain; the unified favorites API belongs here, and #7963 supplies SDK asset data.

## Automated verification

December 11 verification at `2663408cec`: 97 focused favorites and token-search tests pass, along with formatting, ESLint and dependency checks. TypeScript reports the existing local `sportsApiBaseUrl` configuration error; it does not pass in that environment. These checks do not establish visual/worklet behavior on a native device; the manual EVM checks above remain pending.

## Shared-component boundary review — December 4

Change an existing component only where its current contract prevents reuse. Keep supported rendering, styling and interactions inside that component. Extract EVM store access, EVM-only types and actions into adapters; use narrow data props rather than interchangeable rendering slots when both callers use the same child. Do not add a view wrapper merely to name an existing layout primitive.

| Area reviewed across the stack                           | Boundary retained                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wallet rows and network icons (#7960)                    | Separate per-asset data subscriptions and tap actions feed the same balance row and editing controls. RainbowCoinIcon only widens its chain type; ChainImage adds the actual Solana network badge source.                                                                                     |
| Swap row, input styling and action button (#7984)        | CoinRow owns RainbowCoinIcon and both actions. Styling consumes only its existing color fields. HoldProgress receives its asset instead of reading the EVM provider. The view owns both buttons and explorer interactions; the favorites function resolves chain-specific storage internally. |
| Cards and slider (#7984)                                 | Keep slots for the existing context-bound animated EVM icon, amount inputs, selectors and balances. Their current implementations cannot be reused unchanged by the SDK adapter. Layout and gestures remain shared.                                                                           |
| Keypad, navbar, warnings and fees (#7984)                | Keep provider-derived values/actions outside shared rendering. Retain GasFeeRow and SelectedGasView; remove GasButtonView, which only renamed a Box with a gap. No gas-speed menu or EVM fee subscription is introduced into the SDK view.                                                    |
| Controllers, search and activity (#7985 / #7961 / #7963) | Shared input, keypad and navigation behavior keeps narrow contracts. EVM quote/gas/RAP execution remains in adapters. Search only gains the needed paste-length input; activity keeps the previously agreed guards for unavailable backend fills.                                             |

The custom SOL image branch and hardcoded token defaults were removed in the preceding cleanup. No additional component split is required by this review. Existing EVM animation, loading, formatting and error behavior is preserved; the shared favorites behavior changes are explicit above.
