# Shared swap controller boundaries

This refactor ([#8011](https://github.com/rainbow-me/rainbow/pull/8011)) owns shared swap presentation, controllers and runtime context. It follows shared assets/favorites [#8010](https://github.com/rainbow-me/rainbow/pull/8010) and precedes SDK execution [#8012](https://github.com/rainbow-me/rainbow/pull/8012). It preserves existing EVM behavior and does not select the SDK route path.

`providers/swap-context-contract.ts` defines the common presentation contract; `providers/swap-context.tsx` provides its runtime context. Fields, icons, slider and keypad read `useSwapContext()` directly. The EVM implementation supplies its existing reactive values by reference, and EVM-only quote/gas/search/review consumers use `useEvmSwapContext()`. In #8013, one `SwapProvider` replaces the EVM provider and serves both EVM and SDK routes. No second input store or pass-through field-state props are introduced.

1. `src/__swaps__/screens/Swap/hooks/useSwapInputsController.ts` retains the EVM quote adapter: aggregator parameters, quote prices, analytics and publication to `swapsStore`.
2. `hooks/useSwapInputState.ts` owns the existing input/fiat/slider calculations, debounce, polling, stale-response checks and quote-owner lifecycle. Its asset contract only includes the fields those calculations read; it does not need an EVM address.
3. `hooks/useSwapNumberPad.ts` and `hooks/useSwapNavigation.ts` retain the existing keypad and navigation behavior. The EVM provider owns these hooks and exposes their actions through context to the shared controls.
4. `hooks/useSwapExecution.ts` owns the review/submission gate and polling stop. `utils/executeEvmSwap.ts` retains wallet loading, gas, nonce, delegation, RAP execution, failures, recents, analytics and dismissal. SDK versus sequential execution still branches inside RAPs.

Paths in steps 2–4 are relative to `src/__swaps__/screens/Swap/`.

Automated tests in #8011 cover the shared asset fields, search input, chain badge, animated styles and EVM quote lifecycle. They do not run the keypad, `useSwapExecution` or `executeEvmSwap`. Record the checked revision and installed dependencies with each run; automated checks do not establish native gesture or funded execution behavior.

SDK execution services follow in #8012; [#8013](https://github.com/rainbow-me/rainbow/pull/8013) then connects SDK routes to these hooks. Prepared SDK handles stay on JavaScript; the UI thread receives an execution ID and display projection. EVM's quote and gas stores remain EVM-specific. The SDK's exact-input/full-sponsorship constraints are not changed by this refactor.
