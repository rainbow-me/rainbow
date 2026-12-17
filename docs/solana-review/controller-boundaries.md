# Shared swap controller boundaries

This refactor ([#7985](https://github.com/rainbow-me/rainbow/pull/7985)) owns shared swap presentation, controllers and runtime context. It follows shared assets/favorites [#7984](https://github.com/rainbow-me/rainbow/pull/7984) and precedes SDK execution [#7961](https://github.com/rainbow-me/rainbow/pull/7961). It preserves existing EVM behavior and does not select the SDK route path.

`providers/swap-context-contract.ts` defines the common presentation contract; `providers/swap-context.tsx` provides its runtime context. Fields, icons, slider and keypad read `useSwapContext()` directly. The EVM implementation supplies its existing reactive values by reference, and EVM-only quote/gas/search/review consumers use `useEvmSwapContext()`. The public `SwapProvider` gains SDK selection in #7963, where only the active controller mounts. No second input store or pass-through field-state props are introduced.

1. `src/__swaps__/screens/Swap/hooks/useSwapInputsController.ts` retains the EVM quote adapter: aggregator parameters, quote prices, analytics and publication to `swapsStore`.
2. `hooks/useSwapInputState.ts` owns the existing input/fiat/slider calculations, debounce, polling, stale-response checks and quote-owner lifecycle. Its asset contract only includes the fields those calculations read; it does not need an EVM address.
3. `hooks/useSwapNumberPad.ts` and `hooks/useSwapNavigation.ts` retain the existing keypad and navigation behavior. The EVM provider owns these hooks and exposes their actions through context to the shared controls.
4. `hooks/useSwapExecution.ts` owns the review/submission gate and polling stop. `utils/executeEvmSwap.ts` retains wallet loading, gas, nonce, delegation, RAP execution, failures, recents, analytics and dismissal. SDK versus sequential execution still branches inside RAPs.

Paths in steps 2–4 are relative to `src/__swaps__/screens/Swap/`.

Verification covers shared inputs, keypad/navigation, provider wiring and EVM execution. The local TypeScript check has the existing debug configuration error: missing `sportsApiBaseUrl`. Record the checked revision and installed dependencies with each run; automated checks do not establish native gesture or funded execution behavior.

SDK execution services follow in #7961; #7963 then connects SDK routes to these hooks. Prepared SDK handles stay on JavaScript; the UI thread receives an execution ID and display projection. EVM's quote and gas stores remain EVM-specific. The SDK's exact-input/full-sponsorship constraints are not changed by this refactor.
