# Shared swap controller boundaries

This refactor ([#7985](https://github.com/rainbow-me/rainbow/pull/7985)) sits after shared presentation [#7984](https://github.com/rainbow-me/rainbow/pull/7984) and before SDK execution [#7961](https://github.com/rainbow-me/rainbow/pull/7961). It preserves the existing EVM behavior and does not select the SDK route path.

1. `src/__swaps__/screens/Swap/hooks/useSwapInputsController.ts` retains the EVM quote adapter: aggregator parameters, quote prices, analytics and publication to `swapsStore`.
2. `hooks/useSwapInputState.ts` owns the existing input/fiat/slider calculations, debounce, polling, stale-response checks and quote-owner lifecycle. Its asset contract only includes the fields those calculations read; it does not need an EVM address.
3. `hooks/useSwapNumberPad.ts` and `hooks/useSwapNavigation.ts` retain the existing keypad and navigation behavior. `SwapNumberPad` and `SwapProvider` remain their EVM consumers.
4. `hooks/useSwapExecution.ts` owns the review/submission gate and polling stop. `utils/executeEvmSwap.ts` retains wallet loading, gas, nonce, delegation, RAP execution, failures, recents, analytics and dismissal. SDK versus sequential execution still branches inside RAPs.

Paths in steps 2–4 are relative to `src/__swaps__/screens/Swap/`.

The extraction passed the same 354 tests before and after the change. Dependency checks pass. The local TypeScript check has the existing debug configuration error: missing `sportsApiBaseUrl`. These are automated checks, not native gesture or funded execution verification. The implementation worktree uses stores 0.13.0; the published stack uses 0.13.4, so publication is additionally checked against that version.

SDK execution services follow in #7961; #7963 then connects SDK routes to these hooks. Prepared SDK handles stay on JavaScript; the UI thread receives an execution ID and display projection. EVM's quote and gas stores remain EVM-specific. The SDK's exact-input/full-sponsorship constraints are not changed by this refactor.
