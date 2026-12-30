# Change Log

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/)

## [Unreleased]

### Added

### Changed

### Removed

### Fixed

### Security

### Internal

### Testing

## [2.0.52](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.52)

### Changed

- Bump iOS and Android to v2.0.52 (https://github.com/rainbow-me/rainbow/pull/8019)
- Match the MWP SDK in dapp request tests and cover Permit2 typed data (https://github.com/rainbow-me/rainbow/pull/8022)

### Fixed

- Validate dapp request params before the signing sheet opens (https://github.com/rainbow-me/rainbow/pull/8016)
- Update `eth-sig-util` and check typed data field formats (https://github.com/rainbow-me/rainbow/pull/8024)

## [2.0.51](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.51)

### Added

- Label tokenized stocks and stablecoins with a Token Details section and info sheets (https://github.com/rainbow-me/rainbow/pull/7967)
- Show the underlying stock name for tokenized stocks in the wallet list (https://github.com/rainbow-me/rainbow/pull/7974)
- Add Cash Balance widget to the wallet screen (https://github.com/rainbow-me/rainbow/pull/7777)
- Enable paired mnemonic accounts for Solana [1/5] (https://github.com/rainbow-me/rainbow/pull/7959)
- Add Coinflow Add Cash amount sheet with an Apple Pay receive estimate (https://github.com/rainbow-me/rainbow/pull/7979)
- Add Underlying Asset sheet (APP-4228) (https://github.com/rainbow-me/rainbow/pull/7990)
- Link perp markets and spot tokens (Underlying Asset, Perp info, Spot Trade and Perp cards) (https://github.com/rainbow-me/rainbow/pull/7989)
- Add local simulation engine (https://github.com/rainbow-me/rainbow/pull/7980)
- Integrate simulation previews (https://github.com/rainbow-me/rainbow/pull/7981)
- Show the underlying company's description on tokenized stocks (https://github.com/rainbow-me/rainbow/pull/7999)
- Apply design feedback to the perp, issuer and Trade Spot cards (APP-4261) (https://github.com/rainbow-me/rainbow/pull/7995)
- Authorize Coinflow Apple Pay purchases on iOS (APP-4155) (https://github.com/rainbow-me/rainbow/pull/8001)
- Add Buy + Trade Perp buttons on tokenized stock sheet (APP-4259) (https://github.com/rainbow-me/rainbow/pull/7994)

### Changed

- Bump iOS and Android to v2.0.51 (https://github.com/rainbow-me/rainbow/pull/7964)
- Bump `react-native-interaction-primitives` and `react-native-blur-view` (https://github.com/rainbow-me/rainbow/pull/7972)
- Simplify assets and positions stores (https://github.com/rainbow-me/rainbow/pull/7947)
- Request wallet summaries only for wallets that are due (https://github.com/rainbow-me/rainbow/pull/7970)

### Fixed

- Use the underlying stock's icon in the wallet list and the token sheet's Balance card (https://github.com/rainbow-me/rainbow/pull/7978)
- Skip simulation on chains where the backend can't simulate (https://github.com/rainbow-me/rainbow/pull/7971)
- Don't report exit fee RPC transport failures as errors (https://github.com/rainbow-me/rainbow/pull/7988)
- Show the icon on the last token in the send asset list (https://github.com/rainbow-me/rainbow/pull/7998)
- Restore charts, reconcile fills from trades, and support fractional payouts for Polymarket (https://github.com/rainbow-me/rainbow/pull/7997)
- Use the underlying stock's icon in the send flow (APP-4260) (https://github.com/rainbow-me/rainbow/pull/7996)
- Let wallets with a perps balance open positions without onchain funds (APP-4022) (https://github.com/rainbow-me/rainbow/pull/8002)
- Don't fetch Hyperliquid account data without a wallet address (https://github.com/rainbow-me/rainbow/pull/7992)

## [2.0.50](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.50)

### Added

- Add matchup title and hide the empty scoreboard in game sheets in Sports (https://github.com/rainbow-me/rainbow/pull/7944)
- Show the Polymarket value and wallet switcher in the Sports header (https://github.com/rainbow-me/rainbow/pull/7948)
- Label perp markets and show platform and deployer in About in Perps (https://github.com/rainbow-me/rainbow/pull/7953)

### Changed

- Drop spreads from game cards and show the payout multiple in Sports (https://github.com/rainbow-me/rainbow/pull/7945)
- Require review for token identity changes and auto-approve version bumps in Cubic (https://github.com/rainbow-me/rainbow/pull/7943)
- Bump iOS and Android to v2.0.50 (https://github.com/rainbow-me/rainbow/pull/7942)

### Fixed

- Read the RNBW staking exit fee in its own store (https://github.com/rainbow-me/rainbow/pull/7941)
- Show the matchup title for games outside the sports catalog (https://github.com/rainbow-me/rainbow/pull/7949)
- Remove the grey band inside light game cards on Android (https://github.com/rainbow-me/rainbow/pull/7950)
- Open the Predictions sheet directly on the requested tab (https://github.com/rainbow-me/rainbow/pull/7952)
- Skip swap gas simulation on chains where the backend can't simulate (https://github.com/rainbow-me/rainbow/pull/7954)
- Show Simulation Unavailable when the backend simulation fails (https://github.com/rainbow-me/rainbow/pull/7955)

## [2.0.49](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.49)

### Added

- Restore builder attribution in Polymarket (https://github.com/rainbow-me/rainbow/pull/7937)
- Search tokens to buy through token search v2 behind its flag in swap (https://github.com/rainbow-me/rainbow/pull/7931)

### Changed

- Consolidate ENS queries and registration state (https://github.com/rainbow-me/rainbow/pull/7912)
- Use UIKit child containment for sheet screens on iOS (https://github.com/rainbow-me/rainbow/pull/7921)
- Commit Info.plists in the format pod install writes (https://github.com/rainbow-me/rainbow/pull/7939)
- Bump iOS and Android to v2.0.49 (https://github.com/rainbow-me/rainbow/pull/7936)

### Fixed

- Support native iOS interruptible sheet navigation and polish scroll tracking (https://github.com/rainbow-me/rainbow/pull/7920)
- Handle user assets without a networks map (https://github.com/rainbow-me/rainbow/pull/7940)

## [2.0.48](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.48)

### Added

- Add v2 search data layer for token search behind a flag (https://github.com/rainbow-me/rainbow/pull/7929)
- Enable searching tokens through token search v2 behind its flag in discover (https://github.com/rainbow-me/rainbow/pull/7930)
- Support Protocol V2 for Polymarket and rework order execution and account state (https://github.com/rainbow-me/rainbow/pull/7917)
- Support optimistic position and balance updates for Polymarket (https://github.com/rainbow-me/rainbow/pull/7924)
- Update Polymarket positions on order acceptance (https://github.com/rainbow-me/rainbow/pull/7925)
- Apply position redemptions on relay acceptance for Polymarket (https://github.com/rainbow-me/rainbow/pull/7926)

### Changed

- Bump Android version code to 327 (https://github.com/rainbow-me/rainbow/pull/7919)
- Bump iOS and Android to v2.0.48 (https://github.com/rainbow-me/rainbow/pull/7928)
- Bump SDK to 0.4.2 for Elysium (https://github.com/rainbow-me/rainbow/pull/7934)

### Fixed

- Prevent `getHighContrastColor` from throwing due to invalid colors (https://github.com/rainbow-me/rainbow/pull/7933)
- Fix stale currency conversion for perps and Polymarket balances (https://github.com/rainbow-me/rainbow/pull/7935)

## [2.0.47](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.47)

### Added

- Add Recover Lost Passkey to the sign-in gate (https://github.com/rainbow-me/rainbow/pull/7869)
- Toggle the staging backend from Developer Settings (https://github.com/rainbow-me/rainbow/pull/7884)
- Support betting from Sports cards on Polymarket (https://github.com/rainbow-me/rainbow/pull/7851)
- Add unrealized P&L pill on the expanded sheet (https://github.com/rainbow-me/rainbow/pull/7877)
- Add P&L sheet for ERC-20 spot trades (https://github.com/rainbow-me/rainbow/pull/7878)
- Add Top Holders on the expanded sheet (https://github.com/rainbow-me/rainbow/pull/7885)
- Add API client and shared game store for Sports (https://github.com/rainbow-me/rainbow/pull/7852)
- Update scores and market selection in event sheets for Sports (https://github.com/rainbow-me/rainbow/pull/7853)
- Add Sports components and page data stores (https://github.com/rainbow-me/rainbow/pull/7854)
- Add Holding, Unrealized and Realized tabs to Top Holders (https://github.com/rainbow-me/rainbow/pull/7900)
- Add analytics for P&L sheet, P&L pill and Top Holders (https://github.com/rainbow-me/rainbow/pull/7908)
- Resolve names and records through the Universal Resolver for ENS (https://github.com/rainbow-me/rainbow/pull/7909)

### Changed

- Clean up and optimize color helpers and Border (https://github.com/rainbow-me/rainbow/pull/7866)
- Bump iOS and Android to v2.0.47 (https://github.com/rainbow-me/rainbow/pull/7872)
- Remove Quick Buy section from expanded sheet (https://github.com/rainbow-me/rainbow/pull/7882)
- Add cubic review instructions (https://github.com/rainbow-me/rainbow/pull/7883)
- Render charts through native Skia picture views (https://github.com/rainbow-me/rainbow/pull/7823)
- Clean up and optimize CandlestickChart (https://github.com/rainbow-me/rainbow/pull/7828)
- Add generated API types for sports (https://github.com/rainbow-me/rainbow/pull/7850)
- Clean up and optimize live tokens (https://github.com/rainbow-me/rainbow/pull/7890)
- Replace the Predictions sports list with Sports (https://github.com/rainbow-me/rainbow/pull/7855)
- Replace King of the Hill with the Sports tab (https://github.com/rainbow-me/rainbow/pull/7856)
- Update prediction cards and remove the Discover Sports tab (https://github.com/rainbow-me/rainbow/pull/7857)
- Cover list visibility tracking and live prices with tests (https://github.com/rainbow-me/rainbow/pull/7875)
- Cover Discover lists and bet loading with tests for Predictions (https://github.com/rainbow-me/rainbow/pull/7859)
- Cover game caching, search, and price subscriptions with tests for Sports (https://github.com/rainbow-me/rainbow/pull/7860)
- Configure Cubic auto-approval criteria and exclusions (https://github.com/rainbow-me/rainbow/pull/7904)
- Consolidate address and name handling for ENS (https://github.com/rainbow-me/rainbow/pull/7910)

### Fixed

- Fix stuck refresh indicators on iOS (https://github.com/rainbow-me/rainbow/pull/7873)
- Use default remote config in E2E (https://github.com/rainbow-me/rainbow/pull/7880)
- Offer sign-in when recovery finds the account's passkey already on the device (https://github.com/rainbow-me/rainbow/pull/7870)
- Clean up list visibility tracking and live price subscriptions (https://github.com/rainbow-me/rainbow/pull/7874)
- Keep rainbowFetch's timeout off the caller's AbortController (https://github.com/rainbow-me/rainbow/pull/7893)
- Match the excluded-tokens info sheet to design in spot-pnl (https://github.com/rainbow-me/rainbow/pull/7902)
- Use one number format for Top Holders, the P&L sheet and the pill (https://github.com/rainbow-me/rainbow/pull/7899)
- Hide Top Holders for stablecoins and native assets, show holder ENS on P&L sheet (https://github.com/rainbow-me/rainbow/pull/7898)
- Open the P&L sheet at full height and match the no-P&L state to design (https://github.com/rainbow-me/rainbow/pull/7905)
- Fix accent color handling in Sports (https://github.com/rainbow-me/rainbow/pull/7901)
- Keep ENS enum value names so codegen output type-checks (https://github.com/rainbow-me/rainbow/pull/7907)
- Open the P&L sheet from Top Holders with the row's trades (https://github.com/rainbow-me/rainbow/pull/7906)
- Fix market caps for sub-$1 entries in Top Holders, abbreviated MCs on the P&L sheet (https://github.com/rainbow-me/rainbow/pull/7913)
- Replace expired ENS name in E2E (https://github.com/rainbow-me/rainbow/pull/7915)
- Migrate Polymarket to Data API v2 (https://github.com/rainbow-me/rainbow/pull/7916)

## [2.0.46](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.46)

### Added

- Implement state coming soon sheet for NY (https://github.com/rainbow-me/rainbow/pull/7815)
- Add `SkiaAnimatedNumber` (https://github.com/rainbow-me/rainbow/pull/7816)
- Add rejection feedback and interruptible shakes to keypad (https://github.com/rainbow-me/rainbow/pull/7818)
- Add fee policy and polish Add Cash flow (https://github.com/rainbow-me/rainbow/pull/7817)
- Warn unsupported wallets before Cash setup (https://github.com/rainbow-me/rainbow/pull/7835)
- Allow checking KYC fast if bootstrap token is still valid (https://github.com/rainbow-me/rainbow/pull/7827)
- Handle VPN detection responses (https://github.com/rainbow-me/rainbow/pull/7832)
- Prompt existing-passkey users to sign in before account recovery in Add Cash (https://github.com/rainbow-me/rainbow/pull/7822)
- Show unavailable notice to blocked users (https://github.com/rainbow-me/rainbow/pull/7846)
- Add remote flag to pause Cash sign-ups (https://github.com/rainbow-me/rainbow/pull/7845)
- Add internal prototype for side drawer (https://github.com/rainbow-me/rainbow/pull/7829)
- Set up feature flags for Solana (https://github.com/rainbow-me/rainbow/pull/7865)
- Make order submission hardened against double spend (https://github.com/rainbow-me/rainbow/pull/7824)

### Changed

- Introduce market domain for price-change display (https://github.com/rainbow-me/rainbow/pull/7813)
- Bump iOS and Android to v2.0.46 (https://github.com/rainbow-me/rainbow/pull/7830)
- Remove Add Cash gear icon (https://github.com/rainbow-me/rainbow/pull/7834)
- Bump `react-native-turbo-haptics` to `1.2.0` (https://github.com/rainbow-me/rainbow/pull/7840)
- Bump `@storesjs/stores` to `0.12.0` (https://github.com/rainbow-me/rainbow/pull/7836)
- Send analytics events directly to PostHog (https://github.com/rainbow-me/rainbow/pull/7842)
- Bump `react-native-blur-view` (https://github.com/rainbow-me/rainbow/pull/7847)
- Migrate tests from Jest to Vitest (https://github.com/rainbow-me/rainbow/pull/7864)

### Fixed

- Correct unequal continuous corners and animated text rendering on iOS (https://github.com/rainbow-me/rainbow/pull/7820)
- Correct Android `SkiaAnimatedNumber` width style (https://github.com/rainbow-me/rainbow/pull/7833)
- Fix stuck Cash passkey sign-ins (https://github.com/rainbow-me/rainbow/pull/7831)
- Use backend unsupported state metadata (https://github.com/rainbow-me/rainbow/pull/7843)
- Fix e2e failures and input bugs (https://github.com/rainbow-me/rainbow/pull/7863)
- Support nested button presses on Android (https://github.com/rainbow-me/rainbow/pull/7848)
- Fix Skia and image rendering bugs on native (https://github.com/rainbow-me/rainbow/pull/7849)

## [2.0.45](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.45)

### Added

- Gate Add Cash screen with authentication (https://github.com/rainbow-me/rainbow/pull/7811)

### Changed

- Bump iOS and Android to v2.0.45 (https://github.com/rainbow-me/rainbow/pull/7810)
- Refactor design-system to use useState over app lazyRef hook in Skia font manager (https://github.com/rainbow-me/rainbow/pull/7789)
- Disallow src/vendor importing app code in dep-cruiser (https://github.com/rainbow-me/rainbow/pull/7803)
- Drop app-level SharedOrDerivedValue alias for reanimated's own types (https://github.com/rainbow-me/rainbow/pull/7804)
- Move opacity color helper from framework into the design system (https://github.com/rainbow-me/rainbow/pull/7805)
- Convert local-auth and app-icon features to named exports (https://github.com/rainbow-me/rainbow/pull/7806)
- Reduce circular dependencies from 30 to 17 (https://github.com/rainbow-me/rainbow/pull/7762)
- Reduce circular dependencies from 17 to 0 (https://github.com/rainbow-me/rainbow/pull/7763)
- Document PR scope and review contract in AGENTS.md (https://github.com/rainbow-me/rainbow/pull/7787)
- Convert all mechanical default exports to named (https://github.com/rainbow-me/rainbow/pull/7812)
- Update Add Cash intro availability copy for NY and CA (https://github.com/rainbow-me/rainbow/pull/7814)
- Upgrade SDK for Arc support (https://github.com/rainbow-me/rainbow/pull/7826)

### Fixed

- Fix variable order polling and validate ramp responses (https://github.com/rainbow-me/rainbow/pull/7750)
- Improve accuracy of displayed gas estimates in swaps (https://github.com/rainbow-me/rainbow/pull/7809)
- Stop calling arc's Popular in Rainbow endpoint in swaps (https://github.com/rainbow-me/rainbow/pull/7821)
- Map jinchung GitHub handle to Slack user in E2E failure alerts (https://github.com/rainbow-me/rainbow/pull/7825)

## [2.0.44](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.44)

### Added

- Route signed image URLs through our own CDN behind a flag (https://github.com/rainbow-me/rainbow/pull/7792)

### Changed

- Reduce circular dependencies from 47 to 30 (https://github.com/rainbow-me/rainbow/pull/7761)
- Remove dead test-mode gradient override from Box (https://github.com/rainbow-me/rainbow/pull/7794)
- Remove test-mode gradient swap from FastCurrencySelectionRow (https://github.com/rainbow-me/rainbow/pull/7795)
- Remove test-mode rendering fork from GradientText (https://github.com/rainbow-me/rainbow/pull/7793)
- Remove IS_TEST rendering fork in TextShadow (https://github.com/rainbow-me/rainbow/pull/7791)
- Add dep cruiser checks for UI runtime and store libs (https://github.com/rainbow-me/rainbow/pull/7784)
- Move cross-feature shared code out of screens/ internals (https://github.com/rainbow-me/rainbow/pull/7801)
- Deduplicate TapToDismiss into one shared component (https://github.com/rainbow-me/rainbow/pull/7797)
- Add boundary rules for the app root and feature screens in deps-check (https://github.com/rainbow-me/rainbow/pull/7802)
- Inline Skia font manager unmount cleanup in design-system (https://github.com/rainbow-me/rainbow/pull/7790)
- Move token amount parsing out of framework into token domain (https://github.com/rainbow-me/rainbow/pull/7788)
- Move getDeterministicIndex out of framework (https://github.com/rainbow-me/rainbow/pull/7714)
- Decouple vendored ens-avatar from app code (https://github.com/rainbow-me/rainbow/pull/7786)
- Bump iOS and Android to v2.0.44 (https://github.com/rainbow-me/rainbow/pull/7807)

### Fixed

- Prevent backdrop dismissal during money flows in CASH (https://github.com/rainbow-me/rainbow/pull/7800)
- Treat 408 and 429 as ambiguous in CASH (https://github.com/rainbow-me/rainbow/pull/7799)
- Fix logger throwing transport silencing transports after it (https://github.com/rainbow-me/rainbow/pull/7775)
- Normalize purchase transaction hashes in CASH (https://github.com/rainbow-me/rainbow/pull/7798)
- Ensure swap polling and quote updates stop after unmount (https://github.com/rainbow-me/rainbow/pull/7808)

## [2.0.43](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.43)

### Added

- Switch to the production platform (https://github.com/rainbow-me/rainbow/pull/7723)
- Remove credit card (https://github.com/rainbow-me/rainbow/pull/7729)
- Add tests for updated transaction watching behavior (https://github.com/rainbow-me/rainbow/pull/7724)
- Run the send journeys on iOS (https://github.com/rainbow-me/rainbow/pull/7720)
- Add setup progress indicator (https://github.com/rainbow-me/rainbow/pull/7739)
- Use buy/sell buttons for owned tokens in expanded sheet (https://github.com/rainbow-me/rainbow/pull/7747)
- Cover URL signing and image format detection in imgix tests (https://github.com/rainbow-me/rainbow/pull/7764)
- Add feature flag gating Cash Balance wallet display (https://github.com/rainbow-me/rainbow/pull/7776)
- Add account recovery flow (https://github.com/rainbow-me/rainbow/pull/7740)
- Add recovery flow tests (https://github.com/rainbow-me/rainbow/pull/7741)

### Changed

- Update Bivo Credit Card SDK (https://github.com/rainbow-me/rainbow/pull/7707)
- Bump iOS and Android to v2.0.43 (https://github.com/rainbow-me/rainbow/pull/7727)
- Bump Bivo SDK to 0.0.6 (https://github.com/rainbow-me/rainbow/pull/7728)
- Fix .gitignore for .claude dir (https://github.com/rainbow-me/rainbow/pull/7734)
- Remove dead lang.t-era translation tooling (https://github.com/rainbow-me/rainbow/pull/7735)
- Fix tsconfig skipLibCheck to true to align CI and local type checking (https://github.com/rainbow-me/rainbow/pull/7746)
- Refactor SmoothPager to support more complex navigation structures (https://github.com/rainbow-me/rainbow/pull/7731)
- Polish input focus handling (https://github.com/rainbow-me/rainbow/pull/7743)
- Reduce circular dependencies from 606 to 159 (https://github.com/rainbow-me/rainbow/pull/7757)
- Reduce circular dependencies from 159 to 121 (https://github.com/rainbow-me/rainbow/pull/7758)
- Reduce circular dependencies from 121 to 47 (https://github.com/rainbow-me/rainbow/pull/7760)
- Polish setup controls and keyboard management (https://github.com/rainbow-me/rainbow/pull/7745)
- Update Bivo SDK to 0.0.7 (https://github.com/rainbow-me/rainbow/pull/7766)
- Consolidate remote config mocking across test suites (https://github.com/rainbow-me/rainbow/pull/7765)
- Delete the fingerprint override that never runs in Sentry (https://github.com/rainbow-me/rainbow/pull/7773)
- Add type-aware source graph with the first layer rules to deps-check (https://github.com/rainbow-me/rainbow/pull/7782)

### Fixed

- Fix e2e resume cash setup (https://github.com/rainbow-me/rainbow/pull/7726)
- Fix missing transaction when purchase is immediately completed (https://github.com/rainbow-me/rainbow/pull/7730)
- Fix window.addEventListener is undefined (https://github.com/rainbow-me/rainbow/pull/7715)
- Improve client side telemetry redaction around seeds (https://github.com/rainbow-me/rainbow/pull/7736)
- Fix broken e2e - email step (https://github.com/rainbow-me/rainbow/pull/7737)
- Preserve caught errors as causes in telemetry (https://github.com/rainbow-me/rainbow/pull/7738)
- Add money-path failure telemetry (https://github.com/rainbow-me/rainbow/pull/7751)
- Stop leaking amounts, orderId and server text into analytics (https://github.com/rainbow-me/rainbow/pull/7753)
- Fix broken e2e after updating bivo SDK (https://github.com/rainbow-me/rainbow/pull/7769)
- Stop reporting handled NFT image failures as issues in Sentry (https://github.com/rainbow-me/rainbow/pull/7771)
- Allow to go to OTP screen again while resend is blocked (https://github.com/rainbow-me/rainbow/pull/7768)
- Fix original error lost when logger.error gets a non-RainbowError (https://github.com/rainbow-me/rainbow/pull/7774)
- Fix Android builds failing on retired Fabric maven repo (https://github.com/rainbow-me/rainbow/pull/7780)
- Fix dapps fetch Sentry noise (https://github.com/rainbow-me/rainbow/pull/7772)
- Correct handling of blob:, data:, file: URLs in browser (https://github.com/rainbow-me/rainbow/pull/7783)

## [2.0.42](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.42)

### Added

- Setup: SSN + Review Details (https://github.com/rainbow-me/rainbow/pull/7677)
- Add Passkey Screen (https://github.com/rainbow-me/rainbow/pull/7686)
- Link credit card adding with a user account (https://github.com/rainbow-me/rainbow/pull/7689)
- Handle already verified phone number without passkey (https://github.com/rainbow-me/rainbow/pull/7679)
- Link wallet (https://github.com/rainbow-me/rainbow/pull/7696)
- Surface per-test results and retry-passes in the run summary (https://github.com/rainbow-me/rainbow/pull/7704)
- Add status half modals (https://github.com/rainbow-me/rainbow/pull/7711)
- Link creating order to the backend endpoint (https://github.com/rainbow-me/rainbow/pull/7703)
- Handle resume when user KYC been approved already (https://github.com/rainbow-me/rainbow/pull/7717)
- Implement Sign In (https://github.com/rainbow-me/rainbow/pull/7718)
- Allow user to check KYC verification later (https://github.com/rainbow-me/rainbow/pull/7721)

### Changed

- Bump iOS and Android to v2.0.42 (https://github.com/rainbow-me/rainbow/pull/7687)
- Remove dead demo app and packaging from vendored animated-charts (https://github.com/rainbow-me/rainbow/pull/7688)
- Remove useIsWalletEthZero and its dead threading (https://github.com/rainbow-me/rainbow/pull/7683)
- Remove dead exports from vendored animated-charts (https://github.com/rainbow-me/rainbow/pull/7690)
- Use private dev keystore for local builds (https://github.com/rainbow-me/rainbow/pull/7693)
- Update viem and remove patch (https://github.com/rainbow-me/rainbow/pull/7697)
- Remove unreachable AddFundsInterstitial and friends (https://github.com/rainbow-me/rainbow/pull/7682)
- Remove unreachable AssetListHeader and ListHeader (https://github.com/rainbow-me/rainbow/pull/7684)
- Remove dead AnimatePresence and usePressHandler (https://github.com/rainbow-me/rainbow/pull/7691)
- Remove unused CoinCheckButton component (https://github.com/rainbow-me/rainbow/pull/7692)
- Remove dead env plumbing from the CI entry scripts (https://github.com/rainbow-me/rainbow/pull/7699)
- Upgrade Maestro 2.0.10 -> 2.7.0 (https://github.com/rainbow-me/rainbow/pull/7700)
- Remove duplicate Android logcat capture (https://github.com/rainbow-me/rainbow/pull/7702)
- Pin anvil via mise (https://github.com/rainbow-me/rainbow/pull/7708)
- Move test wallet funding out of the app (https://github.com/rainbow-me/rainbow/pull/7709)
- Move EVM primitives out of framework into owning domains (https://github.com/rainbow-me/rainbow/pull/7713)
- Ensure user can not go back after certain milestones (https://github.com/rainbow-me/rainbow/pull/7719)

### Fixed

- Flaky setup resume testing (https://github.com/rainbow-me/rainbow/pull/7698)
- First pass of frozen copy in English on cold start (https://github.com/rainbow-me/rainbow/pull/7705)
- Request failures counted as app crashes in release health (https://github.com/rainbow-me/rainbow/pull/7706)
- Run summary looks complete when a shard reports nothing (https://github.com/rainbow-me/rainbow/pull/7710)
- Redact identifiers from logged URLs and error messages (https://github.com/rainbow-me/rainbow/pull/7712)
- Make transaction watching resilient to high pending volume and request failure (https://github.com/rainbow-me/rainbow/pull/7694)

## [2.0.41](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.41)

### Added

- Add phone verification to cash (https://github.com/rainbow-me/rainbow/pull/7672)
- Add entering firstname/lastname/dob screen to cash (https://github.com/rainbow-me/rainbow/pull/7675)

### Changed

- Manage tool versions via mise (https://github.com/rainbow-me/rainbow/pull/7513)
- Redesign the dep cruiser integration with PR baseline tracking (https://github.com/rainbow-me/rainbow/pull/7670)
- Bump iOS and Android to v2.0.41 (https://github.com/rainbow-me/rainbow/pull/7680)
- Remove no-op chain-balance grouping from the asset sort (https://github.com/rainbow-me/rainbow/pull/7681)

### Fixed

- Minimize Polymarket errors, update @polymarket/clob-client-v2 (https://github.com/rainbow-me/rainbow/pull/7678)

## [2.0.40](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.40)

### Added

- Add credit card linking step (https://github.com/rainbow-me/rainbow/pull/7667)
- Add success screen component (https://github.com/rainbow-me/rainbow/pull/7668)
- Add Rainbow SDK (https://github.com/rainbow-me/rainbow/pull/7676)

### Changed

- Bump iOS and Android to v2.0.40 (https://github.com/rainbow-me/rainbow/pull/7666)
- Extract shared workspace setup into a composite action (https://github.com/rainbow-me/rainbow/pull/7661)
- Split PR checks into per-concern jobs also running on develop (https://github.com/rainbow-me/rainbow/pull/7662)
- Remove vestigial single-screen wrapper stack navigators (https://github.com/rainbow-me/rainbow/pull/7671)

### Fixed

- Fix broken Setup e2e test (https://github.com/rainbow-me/rainbow/pull/7673)
- Fix onboarding to respect opened keyboard (https://github.com/rainbow-me/rainbow/pull/7674)

## [2.0.39](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.39)

### Fixed

- Fixed Polymarket orders failing on markets with certain tick sizes — [#7665](https://github.com/rainbow-me/rainbow/pull/7665)

### Internal

- Extracted the dapp browser into its own feature domain and consolidated its utilities, referrals, and request routing — [#7646](https://github.com/rainbow-me/rainbow/pull/7646), [#7647](https://github.com/rainbow-me/rainbow/pull/7647), [#7648](https://github.com/rainbow-me/rainbow/pull/7648), [#7649](https://github.com/rainbow-me/rainbow/pull/7649), [#7651](https://github.com/rainbow-me/rainbow/pull/7651)
- Updated the dependency-cycle baseline — [#7660](https://github.com/rainbow-me/rainbow/pull/7660)
- Switched iOS CI builds back to the upstream callstackincubator action — [#7659](https://github.com/rainbow-me/rainbow/pull/7659)

## [2.0.38](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.38)

### Changed

- No longer show the game count badge on Discover sports sections — [#7605](https://github.com/rainbow-me/rainbow/pull/7605)

### Removed

- Removed the non-functional POAP claim flow — [#7654](https://github.com/rainbow-me/rainbow/pull/7654)

### Fixed

- Fixed an issue creating Polymarket proxy wallets — [#7657](https://github.com/rainbow-me/rainbow/pull/7657)
- Fixed untranslated text in the wallet backup flow — [#7652](https://github.com/rainbow-me/rainbow/pull/7652)

### Security

- Scoped CI `GITHUB_TOKEN` to least privilege across all workflows — [#7643](https://github.com/rainbow-me/rainbow/pull/7643)

### Internal

- Migrated state/data stores to the `@storesjs/stores` package — [#7421](https://github.com/rainbow-me/rainbow/pull/7421)
- Reorganized domains (delegation, hardware-wallet, config, debug) — [#7609](https://github.com/rainbow-me/rainbow/pull/7609), [#7619](https://github.com/rainbow-me/rainbow/pull/7619), [#7620](https://github.com/rainbow-me/rainbow/pull/7620), [#7621](https://github.com/rainbow-me/rainbow/pull/7621), [#7623](https://github.com/rainbow-me/rainbow/pull/7623), [#7624](https://github.com/rainbow-me/rainbow/pull/7624), [#7629](https://github.com/rainbow-me/rainbow/pull/7629)
- Removed dead NFT Minting and NFT Offers code (disabled in production) — [#7639](https://github.com/rainbow-me/rainbow/pull/7639), [#7634](https://github.com/rainbow-me/rainbow/pull/7634)
- Removed other dead NFT code (SimpleHash, audio player, floor-price/listing) — [#7656](https://github.com/rainbow-me/rainbow/pull/7656), [#7655](https://github.com/rainbow-me/rainbow/pull/7655), [#7641](https://github.com/rainbow-me/rainbow/pull/7641)
- Removed dead Ledger UI, unused debug code, and Android Fastlane lanes — [#7613](https://github.com/rainbow-me/rainbow/pull/7613), [#7614](https://github.com/rainbow-me/rainbow/pull/7614), [#7644](https://github.com/rainbow-me/rainbow/pull/7644)
- Groundwork for the upcoming Cash feature (behind flags) — [#7611](https://github.com/rainbow-me/rainbow/pull/7611), [#7616](https://github.com/rainbow-me/rainbow/pull/7616), [#7640](https://github.com/rainbow-me/rainbow/pull/7640)
- Added a sandbox dev feature — [#7608](https://github.com/rainbow-me/rainbow/pull/7608)
- Replaced bespoke cycle/dependency guards with dependency-cruiser — [#7628](https://github.com/rainbow-me/rainbow/pull/7628), [#7653](https://github.com/rainbow-me/rainbow/pull/7653)
- Routed preferences API errors through Sentry's fetch-error filter — [#7627](https://github.com/rainbow-me/rainbow/pull/7627)
- Ensured shim loading precedes log-producing code — [#7642](https://github.com/rainbow-me/rainbow/pull/7642)
- Added Bitrise workflows; fixed CI runtime/toolchain deprecations, NDK provisioning, and native-lib stripping — [#7637](https://github.com/rainbow-me/rainbow/pull/7637), [#7622](https://github.com/rainbow-me/rainbow/pull/7622), [#7625](https://github.com/rainbow-me/rainbow/pull/7625), [#7626](https://github.com/rainbow-me/rainbow/pull/7626), [#7630](https://github.com/rainbow-me/rainbow/pull/7630), [#7631](https://github.com/rainbow-me/rainbow/pull/7631), [#7632](https://github.com/rainbow-me/rainbow/pull/7632)

### Testing

- Added tests for custom Polymarket fees — [#7636](https://github.com/rainbow-me/rainbow/pull/7636)
- Fixed e2e Anvil forking (Alchemy issue) — [#7615](https://github.com/rainbow-me/rainbow/pull/7615)

## [2.0.37](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.37)

### Added

- Introduce src/app/ for cross-domain orchestration (https://github.com/rainbow-me/rainbow/pull/7602)

### Changed

- Vendor the forked react-native-shadow-stack (https://github.com/rainbow-me/rainbow/pull/7607)
- Move bluetooth permissions into the framework module (https://github.com/rainbow-me/rainbow/pull/7604)
- Move useHardwareBack into the framework module (https://github.com/rainbow-me/rainbow/pull/7606)
- Upgrade React Native to 0.81.6 (https://github.com/rainbow-me/rainbow/pull/7366)
- Extract useWatcher from useTransactionWatcher (https://github.com/rainbow-me/rainbow/pull/7610)
- Bump iOS and Android to v2.0.37 (https://github.com/rainbow-me/rainbow/pull/7612)
- Increment versionCode (https://github.com/rainbow-me/rainbow/pull/7638)
- Reinstate custom Polymarket fees (https://github.com/rainbow-me/rainbow/pull/7635)

### Fixed

- Filter remaining benign Branch noise from Sentry (https://github.com/rainbow-me/rainbow/pull/7603)
- Fix activity list issues (https://github.com/rainbow-me/rainbow/pull/7572)
- Fix(graphql): codegen parse failure on arc's updated schema (https://github.com/rainbow-me/rainbow/pull/7617)
- Fix unstripped native libraries in release builds (https://github.com/rainbow-me/rainbow/commit/06adcccd90bde4208324facc608c668246496137)
- Fix: temp disable App Store rating prompt (https://github.com/rainbow-me/rainbow/pull/7633)

## [2.0.36](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.36)

### Added

- Add Cash Deposits intro panel entry point (APP-3775) (https://github.com/rainbow-me/rainbow/pull/7556)
- Add Add Cash screen and routing based on user's ramp status (https://github.com/rainbow-me/rainbow/pull/7558)
- Add custom amount view with keypad (https://github.com/rainbow-me/rainbow/pull/7568)
- Add USD and token amounts to the Sent transaction event (https://github.com/rainbow-me/rainbow/pull/7587)
- Add AppsFlyer SDK for install attribution (https://github.com/rainbow-me/rainbow/pull/7601)

### Changed

- Remove unused LoadingState component (https://github.com/rainbow-me/rainbow/pull/7573)
- Remove unused timestampsCalculation (https://github.com/rainbow-me/rainbow/pull/7575)
- Remove unused revoke-approval helpers and rap types (https://github.com/rainbow-me/rainbow/pull/7576)
- Remove unused AnimatedScrollView and props allowlists (https://github.com/rainbow-me/rainbow/pull/7577)
- Bump iOS and Android to v2.0.36 (https://github.com/rainbow-me/rainbow/pull/7585)
- Extract currency domain from perps and legacy helpers (https://github.com/rainbow-me/rainbow/pull/7584)
- Dedupe runtime helpers across the production bundle (https://github.com/rainbow-me/rainbow/pull/7588)
- Bump webview fork to include the blocked-nav host callback (https://github.com/rainbow-me/rainbow/pull/7589)
- Consolidate keychain and device auth into a local-auth domain (https://github.com/rainbow-me/rainbow/pull/7590)
- Rename legacy third-party fiat on-ramp flow (https://github.com/rainbow-me/rainbow/pull/7583)
- Move NumberPad into shared components (https://github.com/rainbow-me/rainbow/pull/7567)
- Remove dead CodePush/AppCenter env vars (https://github.com/rainbow-me/rainbow/pull/7597)
- Rename the send domain to transfer (https://github.com/rainbow-me/rainbow/pull/7593)
- Introduce network domain for related files (https://github.com/rainbow-me/rainbow/pull/7591)
- Move send flow components into the transfer domain (https://github.com/rainbow-me/rainbow/pull/7594)
- Finish consolidating the send flow into the transfer domain (https://github.com/rainbow-me/rainbow/pull/7595)
- Convert the transfer domain to named exports (https://github.com/rainbow-me/rainbow/pull/7596)
- Move EIP-681 send launcher into the transfer domain (https://github.com/rainbow-me/rainbow/pull/7598)
- Move network chain metadata into new domain module (https://github.com/rainbow-me/rainbow/pull/7592)

### Fixed

- Fix consistent league slug grouping and filtering (https://github.com/rainbow-me/rainbow/pull/7599)
- Use the project-pinned Node version in Xcode builds (https://github.com/rainbow-me/rainbow/pull/7600)

## [2.0.35](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.35)

### Added

- Add sports league deep links to predictions (https://github.com/rainbow-me/rainbow/pull/7537)
- Add v2 placements and surface schema support (https://github.com/rainbow-me/rainbow/pull/7538)
- Add dynamic market surfaces with list and carousel layouts to discover (https://github.com/rainbow-me/rainbow/pull/7539)
- Add dynamic token market placements to discover (https://github.com/rainbow-me/rainbow/pull/7540)
- Add dynamic perp market placements to discover (https://github.com/rainbow-me/rainbow/pull/7541)
- Add dynamic prediction and sports placements to discover (https://github.com/rainbow-me/rainbow/pull/7542)
- Add live sparkline pulsed chart to charts (https://github.com/rainbow-me/rainbow/pull/7543)
- Add discover v2 swipe navigation and cutover (https://github.com/rainbow-me/rainbow/pull/7553)
- Add Discover v2 card and section analytics (https://github.com/rainbow-me/rainbow/pull/7557)
- Add sponsorship to Unstake (https://github.com/rainbow-me/rainbow/pull/7530)
- Add FIFA sports league filter to predictions (https://github.com/rainbow-me/rainbow/pull/7580)

### Changed

- Refactor perps to share price-change colors, leverage badge, and chart fetch (https://github.com/rainbow-me/rainbow/pull/7535)
- Refactor predictions to extract reusable sports event content (https://github.com/rainbow-me/rainbow/pull/7536)
- Bump iOS and Android to v2.0.35 (https://github.com/rainbow-me/rainbow/pull/7561)
- Deprecate placements v1 (https://github.com/rainbow-me/rainbow/pull/7554)
- Deprecate trending tokens (https://github.com/rainbow-me/rainbow/pull/7555)
- Remove unused Zerion transaction types (https://github.com/rainbow-me/rainbow/pull/7574)

### Fixed

- Fix stale JS bundle in iOS E2E runs on develop (https://github.com/rainbow-me/rainbow/pull/7581)
- Treat test builds as non-store installs in iOS E2E (https://github.com/rainbow-me/rainbow/pull/7559)
- Show all predictions in large placements in discover (https://github.com/rainbow-me/rainbow/pull/7578)
- Disable swipe navigation and fix tab bar padding in discover (https://github.com/rainbow-me/rainbow/pull/7579)

## [2.0.34](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.34)

### Added

- Enable auto session tracking for release health in Sentry (https://github.com/rainbow-me/rainbow/pull/7501)
- Add workflow for Android Play Store build (https://github.com/rainbow-me/rainbow/pull/7468)
- Add copy link to transaction details sheet (https://github.com/rainbow-me/rainbow/pull/7449)
- Add sponsored sends (https://github.com/rainbow-me/rainbow/pull/7486)
- Add per-host Sentry grouping for RS escapes on iOS (https://github.com/rainbow-me/rainbow/pull/7514)
- Add flag-gated sponsored perps deposit execution (https://github.com/rainbow-me/rainbow/pull/7495)
- Add flag-gated sponsored predictions deposit execution (https://github.com/rainbow-me/rainbow/pull/7496)
- Attribute RS escapes by source on iOS (https://github.com/rainbow-me/rainbow/pull/7531)
- Share wallet confirmation helper between stake and unstake (https://github.com/rainbow-me/rainbow/pull/7528)
- Close unstaking sheet once toast is visible (https://github.com/rainbow-me/rainbow/pull/7533)

### Changed

- Remove dead Cloudinary icon-signing fast-path (https://github.com/rainbow-me/rainbow/pull/7443)
- Move iOS e2e to develop only with Slack notifications (https://github.com/rainbow-me/rainbow/pull/7489)
- Move Android E2E to develop only with Slack notifications (https://github.com/rainbow-me/rainbow/pull/7490)
- Extract Send sheet logic into feature module (https://github.com/rainbow-me/rainbow/pull/7485)
- Bump iOS and Android to v2.0.34 (https://github.com/rainbow-me/rainbow/pull/7494)
- Pause Android perf testing pending measurement rethink (https://github.com/rainbow-me/rainbow/pull/7491)
- Dedupe @ethersproject/\* dependencies (https://github.com/rainbow-me/rainbow/pull/7500)
- Single-source signing cert fingerprints (https://github.com/rainbow-me/rainbow/pull/7504)
- Split BackupWalletPrompt rows into dedicated components (https://github.com/rainbow-me/rainbow/pull/7502)
- Remove leftover WalletConnect v1 code (https://github.com/rainbow-me/rainbow/pull/7499)
- Extract iOS build into shared composite action (https://github.com/rainbow-me/rainbow/pull/7505)
- Extract funding deposit execution (https://github.com/rainbow-me/rainbow/pull/7493)
- Add asset info to asset sheet screen analytics (https://github.com/rainbow-me/rainbow/pull/7471)
- Pin Maestro via mise for e2e testing (https://github.com/rainbow-me/rainbow/pull/7511)
- Handle network related error on WC echo server subscription (https://github.com/rainbow-me/rainbow/pull/7512)
- Use new svg2png API for Cloudinary URL construction (https://github.com/rainbow-me/rainbow/pull/7515)
- Remove unused simplifyChartData helper (https://github.com/rainbow-me/rainbow/pull/7525)
- Remove orphaned tokensListenedCache utils (https://github.com/rainbow-me/rainbow/pull/7523)
- Remove unused uniswapAssetsCache util (https://github.com/rainbow-me/rainbow/pull/7521)
- Remove orphaned uniqueTokens constants utils (https://github.com/rainbow-me/rainbow/pull/7522)
- Move marquee list and speed animation into framework/ui (https://github.com/rainbow-me/rainbow/pull/7519)
- Move watchingAlert into wallet domain (https://github.com/rainbow-me/rainbow/pull/7520)
- Consolidate approval flow into new feature directory (https://github.com/rainbow-me/rainbow/pull/7527)
- Default to Go relay backend (https://github.com/rainbow-me/rainbow/pull/7529)
- Remove invalid dapp browser image URL fallbacks (https://github.com/rainbow-me/rainbow/pull/7526)
- Move time utils to framework/core (https://github.com/rainbow-me/rainbow/pull/7524)
- Isolate non-sponsored unstaking from general unstaking flow (https://github.com/rainbow-me/rainbow/pull/7534)
- Expand sports league icons and names for predictions (https://github.com/rainbow-me/rainbow/pull/7545)

### Fixed

- Fix getClaimables Sentry noise (https://github.com/rainbow-me/rainbow/pull/7488)
- Fix Discover v2 UI layout regressions (https://github.com/rainbow-me/rainbow/pull/7492)
- Fix WelcomeScreen CTA shadow/text layering on Android 9 (https://github.com/rainbow-me/rainbow/pull/7498)
- Hide Wipe App + Restart from store builds in dev settings (https://github.com/rainbow-me/rainbow/pull/7503)
- Fix confusing "Not Enabled" cloud row label in backup (https://github.com/rainbow-me/rainbow/pull/7506)
- Silence WC FCM token warning when permission is denied (https://github.com/rainbow-me/rainbow/pull/7508)
- Fix Branch listener Sentry noise (https://github.com/rainbow-me/rainbow/pull/7509)
- Add gas params to unstake (https://github.com/rainbow-me/rainbow/pull/7458)
- Show pending unstake transaction toast (https://github.com/rainbow-me/rainbow/pull/7532)
- Fix send max amount on non 7702 chains (https://github.com/rainbow-me/rainbow/pull/7550)
- Fix lossy conversion of amount in Send flow (https://github.com/rainbow-me/rainbow/pull/7549)
- Fix flicked sponsorship status on stake (https://github.com/rainbow-me/rainbow/pull/7552)
- Fix swap max amount on non 7702 chains (https://github.com/rainbow-me/rainbow/pull/7551)
- Fix remaining send imprecision and ensure prepared call consistency (https://github.com/rainbow-me/rainbow/pull/7547)

## [2.0.33](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.33)

### Added

- Redesigned Sentry environments (https://github.com/rainbow-me/rainbow/pull/7437)
- Ensure new @storesjs/stores stores use the Rainbow logger (https://github.com/rainbow-me/rainbow/pull/7466)
- Add placements content configuration API (https://github.com/rainbow-me/rainbow/pull/7416)
- Migrate users to unified account type (https://github.com/rainbow-me/rainbow/pull/7462)
- Scaffold featured markets carousel placements (https://github.com/rainbow-me/rainbow/pull/7417)
- Add featured perps markets carousel (https://github.com/rainbow-me/rainbow/pull/7418)
- Add H1 sparklines to Perps cards (https://github.com/rainbow-me/rainbow/pull/7419)
- Add Predictions placement carousel (https://github.com/rainbow-me/rainbow/pull/7420)
- Make sparkline charts generic, add line chart data store factory (https://github.com/rainbow-me/rainbow/pull/7456)
- Add line chart store factory tests (https://github.com/rainbow-me/rainbow/pull/7467)

### Changed

- Bump iOS and Android to v2.0.33 (https://github.com/rainbow-me/rainbow/pull/7447)
- Move partial error logging from Sentry to analytics (https://github.com/rainbow-me/rainbow/pull/7448)
- Remove leftover install-state.gz from deleted DS docs (https://github.com/rainbow-me/rainbow/pull/7442)
- Consolidate KOTH into features/king-of-the-hill module (https://github.com/rainbow-me/rainbow/commit/cf2b9aa1d283d46d43581bfb623759ae5a209927)
- Revert consolidation of KOTH into features/king-of-the-hill module (https://github.com/rainbow-me/rainbow/commit/853006841ef87e254bd063079201875d3a9c1110)
- Drop IS_IOS/IS_ANDROID for direct Platform.OS imports (https://github.com/rainbow-me/rainbow/pull/7450)
- Consolidate KOTH into features/king-of-the-hill module (https://github.com/rainbow-me/rainbow/pull/7451)
- Drop ios/android globals for direct Platform.OS imports (https://github.com/rainbow-me/rainbow/pull/7460)
- Move experimental config flags into createStore (https://github.com/rainbow-me/rainbow/pull/7415)
- Use --immutable installs over custom lockfile check (https://github.com/rainbow-me/rainbow/pull/7470)
- Derive card colors from event image (https://github.com/rainbow-me/rainbow/pull/7455)
- Clean up store implementations, placements store types (https://github.com/rainbow-me/rainbow/pull/7457)
- Avoid Hyperliquid rate limits, use live prices for perp cards (https://github.com/rainbow-me/rainbow/pull/7479)
- Extract reusable BackupOptionRow from prompt sheet (https://github.com/rainbow-me/rainbow/pull/7469)
- Update polymarket referral code (https://github.com/rainbow-me/rainbow/pull/7480)

### Fixed

- Fix error logging for token launcher airdrop fetching (https://github.com/rainbow-me/rainbow/pull/7444)
- Stop logging all 4xx errors when fetching transaction (https://github.com/rainbow-me/rainbow/pull/7422)
- Fix overfetching of preferences (https://github.com/rainbow-me/rainbow/pull/7453)
- Fix market price fallback (https://github.com/rainbow-me/rainbow/pull/7477)
- Fix for Discover v2 UI layout regressions (https://github.com/rainbow-me/rainbow/pull/7492)

## [2.0.32](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.32)

### Added

- Set Polymarket referrer inside dapp browser (https://github.com/rainbow-me/rainbow/pull/7388)
- Set Lighter referrer inside dapp browser (https://github.com/rainbow-me/rainbow/pull/7408)
- Add user property analytics for RNBW tier info (https://github.com/rainbow-me/rainbow/pull/7365)
- Implement Polymarket relayer migration (https://github.com/rainbow-me/rainbow/pull/7427)

### Changed

- Correct podfile.lock (https://github.com/rainbow-me/rainbow/pull/7431)
- Update translations from Crowdin (https://github.com/rainbow-me/rainbow/pull/7429)
- Remove claimUserRewards mutation (https://github.com/rainbow-me/rainbow/commit/daf838b4927f8ac4b500c1f9138e8cac12491809)
- Bump iOS and Android to v2.0.32 (https://github.com/rainbow-me/rainbow/pull/7432)
- Hide Farcaster tab from Trending in Discover (https://github.com/rainbow-me/rainbow/pull/7414)
- Remove dead translations and improve i18n coverage (https://github.com/rainbow-me/rainbow/pull/7434)
- Clean up staking card UI (https://github.com/rainbow-me/rainbow/pull/7425)
- Consolidate backup code into features/backup domain module (https://github.com/rainbow-me/rainbow/pull/7430)
- Consolidate gas code into new features/gas directory (https://github.com/rainbow-me/rainbow/pull/7435)
- Move gas speed menu as a shared component (https://github.com/rainbow-me/rainbow/pull/7439)
- Bump versionCode on Android (https://github.com/rainbow-me/rainbow/pull/7440)

## [2.0.31](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.31)

### Added

- Add Polymarket relayer migration (https://github.com/rainbow-me/rainbow/commit/5587138ff85923219d7c721e71e3b4d49bd40e18)

### Changed

- Bump iOS and Android to v2.0.31 (https://github.com/rainbow-me/rainbow/pull/7413)
- Bump @shopify/flash-list from 1.8.2 to 1.8.3 (https://github.com/rainbow-me/rainbow/pull/7396)
- Remove claimUserRewards mutation (https://github.com/rainbow-me/rainbow/commit/daf838b4927f8ac4b500c1f9138e8cac12491809)

### Fixed

- Patch @coinbase/mobile-wallet-protocol-host for forward-compat with RN 0.81 on Android (https://github.com/rainbow-me/rainbow/pull/7397)
- Fix sponsored gas UI flicker (https://github.com/rainbow-me/rainbow/pull/7423)

## [2.0.30](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.30)

### Added

- Integrate new delegation SDK for Sponsored Swaps (https://github.com/rainbow-me/rainbow/pull/7380)

### Changed

- Bump iOS and Android to v2.0.30 (https://github.com/rainbow-me/rainbow/pull/7401)
- Disallow unused imports (https://github.com/rainbow-me/rainbow/pull/7392)
- Update polymarket collateral contracts (https://github.com/rainbow-me/rainbow/pull/7410)

### Fixed

- Fix initial sponsorship prediction (https://github.com/rainbow-me/rainbow/pull/7412)

## [2.0.29](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.29)

### Changed

- Bump iOS and Android to v2.0.29 (https://github.com/rainbow-me/rainbow/pull/7400)

### Fixed

- Correct polymarket data URL (https://github.com/rainbow-me/rainbow/pull/7399)

## [2.0.28](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.28)

### Added

- Account for tier in rewards estimate (https://github.com/rainbow-me/rainbow/pull/7360)
- Stake card top cutout + tier badge design (https://github.com/rainbow-me/rainbow/pull/7347)
- Tier themed buttons (https://github.com/rainbow-me/rainbow/pull/7351)
- Staking card design tweaks (https://github.com/rainbow-me/rainbow/pull/7356)
- Black tier theming (https://github.com/rainbow-me/rainbow/pull/7361)
- Staking earnings decimal formatting design (https://github.com/rainbow-me/rainbow/pull/7358)
- Add name + description + about section to Perps Markets (https://github.com/rainbow-me/rainbow/pull/7354)
- Add RNBW app icon (https://github.com/rainbow-me/rainbow/pull/7379)
- Build against iOS 26 SDK / Xcode 26.3 (https://github.com/rainbow-me/rainbow/pull/7374)
- Polymarket v2 migration (https://github.com/rainbow-me/rainbow/pull/7389)

### Changed

- Auto-order imports via Prettier (https://github.com/rainbow-me/rainbow/pull/7311)
- Bump react-native-video 6.15.0 → 6.19.1 (https://github.com/rainbow-me/rainbow/pull/7322)
- Bump eslint 8.22.0 → 8.57.1 (https://github.com/rainbow-me/rainbow/pull/7318)
- Bump react-native-svg 15.11.2 → 15.15.4 (https://github.com/rainbow-me/rainbow/pull/7324)
- Bump react-native-change-icon 4.0.0 → 5.0.0 (https://github.com/rainbow-me/rainbow/pull/7321)
- Bump react-native-quick-md5 3.0.6 → 3.0.9 (https://github.com/rainbow-me/rainbow/pull/7325)
- Bump @sentry/react-native 6.15.1 → 7.13.0 (https://github.com/rainbow-me/rainbow/pull/7320)
- Migrate react-native-haptic-feedback to react-native-turbo-haptics (https://github.com/rainbow-me/rainbow/pull/7326)
- Add .clang-format for C++/ObjC code formatting (https://github.com/rainbow-me/rainbow/pull/7340)
- Add --active-arch-only to android run script (https://github.com/rainbow-me/rainbow/pull/7339)
- Bump iOS and Android to v2.0.25 (https://github.com/rainbow-me/rainbow/pull/7346)
- Capture adb logcat during e2e test retries (https://github.com/rainbow-me/rainbow/pull/7341)
- Bump iOS and Android to v2.0.26 (https://github.com/rainbow-me/rainbow/pull/7349)
- Bump iOS and Android to v2.0.27 (https://github.com/rainbow-me/rainbow/pull/7352)
- Update react-native-gesture-handler to 2.31.1 (https://github.com/rainbow-me/rainbow/pull/7330)
- Bump react-native-ble-plx 3.2.1 → 3.4.0 (https://github.com/rainbow-me/rainbow/pull/7323)
- Bump @react-native-firebase/\* 20.1.0 → 23.8.8 (https://github.com/rainbow-me/rainbow/pull/7319)
- Retire native module whitelisting (https://github.com/rainbow-me/rainbow/pull/7357)
- Pin @ledgerhq/logs to a single version (https://github.com/rainbow-me/rainbow/pull/7355)
- Use webview fork directly instead of patch-package (https://github.com/rainbow-me/rainbow/pull/7314)
- Update @nktkas/hyperliquid lib (https://github.com/rainbow-me/rainbow/pull/7353)
- Skip 'Sign in with ease' optionally in Google login for e2e tests (https://github.com/rainbow-me/rainbow/pull/7371)
- Centralize Xcode version pin in .xcode-version (https://github.com/rainbow-me/rainbow/pull/7372)
- Bump zustand 4.5.5 → 5.0.10 (https://github.com/rainbow-me/rainbow/pull/7370)
- Bump react-native-screens 4.10.0 → 4.16.0 (https://github.com/rainbow-me/rainbow/pull/7368)
- Polymarket rules component extraction (https://github.com/rainbow-me/rainbow/pull/7369)
- Include .xcode-version in rock build fingerprint (https://github.com/rainbow-me/rainbow/pull/7376)
- Drop custom simulator boot-wait loop for iOS e2e (https://github.com/rainbow-me/rainbow/pull/7375)
- Bump react-native-safe-area-context 5.4.0 → 5.7.0 (https://github.com/rainbow-me/rainbow/pull/7367)
- Bump iOS and Android to v2.0.28 (https://github.com/rainbow-me/rainbow/pull/7386)
- Instrument identify calls to diagnose missing traits (https://github.com/rainbow-me/rainbow/pull/7385)
- Skip iOS prebuild hook in postinstall on non-Darwin (https://github.com/rainbow-me/rainbow/pull/7393)

### Fixed

- Align market fetching to new polymarket API (https://github.com/rainbow-me/rainbow/pull/7328)
- Remove incorrect @ReactMethod in NavbarHeightModule (https://github.com/rainbow-me/rainbow/pull/7317)
- Use Animated.View for RainbowToast inner content container (https://github.com/rainbow-me/rainbow/pull/7336)
- Inline time utility worklet calculations (https://github.com/rainbow-me/rainbow/pull/7335)
- Remove dead TransactionDetailsAddressRow and fix ContextMenu import in ENSIntroSheet (https://github.com/rainbow-me/rainbow/pull/7338)
- Rename SlackSheet internal borderRadius prop to avoid ViewStyle collision (https://github.com/rainbow-me/rainbow/pull/7334)
- Use TAB_BAR_HEIGHT for Android browser search bottom bar position (https://github.com/rainbow-me/rainbow/pull/7345)
- Replace dispatchCommand with runOnJS for browser search input focus (https://github.com/rainbow-me/rainbow/pull/7337)
- Round zIndex value in useAnimatedTab for Fabric compatibility (https://github.com/rainbow-me/rainbow/pull/7332)
- Guard decelerationRate string values to iOS only (https://github.com/rainbow-me/rainbow/pull/7333)
- Restore decelerationRate="normal" on BrowserTab for iOS (https://github.com/rainbow-me/rainbow/pull/7363)
- Remove corner radius on perps share image (https://github.com/rainbow-me/rainbow/pull/7359)
- Use direct reanimated type imports instead of namespace access (https://github.com/rainbow-me/rainbow/pull/7331)
- Surface prebuild hook errors in CI logs (https://github.com/rainbow-me/rainbow/pull/7373)
- Duplicate foreground notification on iOS (https://github.com/rainbow-me/rainbow/pull/7391)
- Enforce EIP-55 on import and heal non-canonical persisted state (https://github.com/rainbow-me/rainbow/pull/7390)
- Staking card height on Android (https://github.com/rainbow-me/rainbow/pull/7395)

## [2.0.27](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.27)

### Added

- Add RNBW app icon (https://github.com/rainbow-me/rainbow/pull/7379)

### Changed

- chore: retire native module whitelisting (https://github.com/rainbow-me/rainbow/pull/7357)
- Bump iOS and Android to v2.0.27 (https://github.com/rainbow-me/rainbow/pull/7352)

### Fixed

- Pinned the webview fork to a specific commit SHA for deterministic installs, replacing a branch-based reference (https://github.com/rainbow-me/rainbow/pull/7314)

## [2.0.26](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.26)

### Added

- Add Liquid token launcher (https://github.com/rainbow-me/rainbow/pull/7292)
- Add staking amount selection screen (https://github.com/rainbow-me/rainbow/pull/7272)
- Add basic membership tier card (https://github.com/rainbow-me/rainbow/pull/7281)
- Add basic earnings card (https://github.com/rainbow-me/rainbow/pull/7282)
- Add membership tiers sheet (https://github.com/rainbow-me/rainbow/pull/7284)
- Add membership card wrapper and card redesigns (https://github.com/rainbow-me/rainbow/pull/7286)
- Add tier progress bar and membership tier card redesign (https://github.com/rainbow-me/rainbow/pull/7287)
- Add exit penalty recovery progress meter and screen polish (https://github.com/rainbow-me/rainbow/pull/7288)
- Add unstake sheet complete design (https://github.com/rainbow-me/rainbow/pull/7290)
- Add staking learn sheet complete designs (https://github.com/rainbow-me/rainbow/pull/7291)
- Add buy CTA if min stake balance not met (https://github.com/rainbow-me/rainbow/pull/7297)
- Add custom submit button support for deposit funding system (https://github.com/rainbow-me/rainbow/pull/7298)
- Prevent hardware wallets from using staking (https://github.com/rainbow-me/rainbow/pull/7301)
- Add skeleton loading states and no fallback exit penalty (https://github.com/rainbow-me/rainbow/pull/7305)

### Changed

- Include .github in prettier formatting (https://github.com/rainbow-me/rainbow/pull/7306)
- Bump iOS and Android to v2.0.23 (https://github.com/rainbow-me/rainbow/pull/7307)
- Upgrade prettier v3.2.5 to v3.8.1 (https://github.com/rainbow-me/rainbow/pull/7309)
- Auto-sort package.json keys via Prettier plugin (https://github.com/rainbow-me/rainbow/pull/7310)
- Small design and formatting fixes (https://github.com/rainbow-me/rainbow/pull/7285)
- Add staking analytics events (https://github.com/rainbow-me/rainbow/pull/7295)
- Read unstake penalty from contract (https://github.com/rainbow-me/rainbow/pull/7296)
- Move strings to i18n (https://github.com/rainbow-me/rainbow/pull/7300)
- Remove dead DS docs site and playground (https://github.com/rainbow-me/rainbow/pull/7313)
- Bump iOS and Android to v2.0.24 (https://github.com/rainbow-me/rainbow/pull/7315)
- Bump iOS and Android to v2.0.25 (https://github.com/rainbow-me/rainbow/pull/7346)
- Bump iOS and Android to v2.0.26 (https://github.com/rainbow-me/rainbow/commit/e71dd9a86cd21a289d96cd2772e47ba73287dec4)

### Fixed

- Fix misc Android fixes (https://github.com/rainbow-me/rainbow/pull/7293)
- Fix RNBW rewards claim sheet design and nav (https://github.com/rainbow-me/rainbow/pull/7294)
- Fix misc small fixes (https://github.com/rainbow-me/rainbow/pull/7299)
- Add fallback tier visuals (https://github.com/rainbow-me/rainbow/pull/7308)
- Fix to align market fetching to new Polymarket api (https://github.com/rainbow-me/rainbow/pull/7328)

## [2.0.22](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.22)

### Added

- Feature: Liquid token launcher (https://github.com/rainbow-me/rainbow/pull/7292)

## [2.0.21](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.21)

### Added

- Add regression tests for emoji resolution paths (https://github.com/rainbow-me/rainbow/pull/7173)
- Always show notification prompt in onboarding (https://github.com/rainbow-me/rainbow/pull/7108)
- Add perps PnL share image (https://github.com/rainbow-me/rainbow/pull/7139)
- Add PnL graphic to trade details sheet (https://github.com/rainbow-me/rainbow/pull/7140)
- Show trade details sheet after closing perps position (https://github.com/rainbow-me/rainbow/pull/7142)
- Encode position leverage in cloid (https://github.com/rainbow-me/rainbow/pull/7143)
- Add carousel for PnL share image selection (https://github.com/rainbow-me/rainbow/pull/7198)
- Add paginated fetching for events browse screen in predictions (https://github.com/rainbow-me/rainbow/pull/7203)
- Introduce IS_INTERNAL and IS_STORE_INSTALL flags (https://github.com/rainbow-me/rainbow/pull/7244)
- Add cross-platform install source detection (https://github.com/rainbow-me/rainbow/pull/7258)
- Add RNBW membership tab and feature flag (https://github.com/rainbow-me/rainbow/pull/7228)

### Changed

- Remove emoji-datasource from dependencies (https://github.com/rainbow-me/rainbow/pull/7174)
- Remove points feature code (https://github.com/rainbow-me/rainbow/pull/7102)
- Bump iOS and Android to v2.0.21 (https://github.com/rainbow-me/rainbow/pull/7214)
- Remove all remote promo sheet related code (https://github.com/rainbow-me/rainbow/pull/7202)
- Revert fix for missing timestamps on custom breadcrumbs (https://github.com/rainbow-me/rainbow/commit/99306878d16fa8fff2e3d58fa0119e3171dec968)
- Colocate unit test files next to source modules (https://github.com/rainbow-me/rainbow/pull/7223)
- Consolidate ENS domain into src/features/ens/ (https://github.com/rainbow-me/rainbow/pull/7197)
- Move ens-avatar fork to src/vendor (https://github.com/rainbow-me/rainbow/pull/7231)
- Consolidate wallet-connect domain into src/features/wallet-connect (https://github.com/rainbow-me/rainbow/pull/7230)
- Colocate integration tests next to positions transform module (https://github.com/rainbow-me/rainbow/pull/7224)
- Enforce colocated test file placement in ESLint (https://github.com/rainbow-me/rainbow/pull/7232)
- Document SimpleHash shutdown and viem migration path for ens-avatar (https://github.com/rainbow-me/rainbow/pull/7238)
- Remove src/features/perps/components/Slider/index.ts barrel file (https://github.com/rainbow-me/rainbow/pull/6995)
- Remove stale CodeQL workflow in favor of GitHub default setup (https://github.com/rainbow-me/rainbow/pull/7241)
- Remove src/navigation/index.ts barrel file (https://github.com/rainbow-me/rainbow/pull/6996)
- Remove src/notifications/settings/index.ts barrel file (https://github.com/rainbow-me/rainbow/pull/6997)
- Remove src/parsers/index.ts barrel file (https://github.com/rainbow-me/rainbow/pull/6998)
- Remove unused SVG icons and dead Icon.js entries (https://github.com/rainbow-me/rainbow/pull/7243)
- Remove src/theme/index.ts barrel file (https://github.com/rainbow-me/rainbow/pull/7000)
- Remove src/references/index.ts barrel file (https://github.com/rainbow-me/rainbow/pull/6999)
- Remove src/config/index.ts barrel file (https://github.com/rainbow-me/rainbow/pull/6991)
- Upgrade yarn from 4.2.2 to 4.13.0 (https://github.com/rainbow-me/rainbow/pull/7245)
- Remove unused ToolbarTextButton component from DappBrowser (https://github.com/rainbow-me/rainbow/pull/7268)
- Remove dead code from pre-userAssetsStore era in assets (https://github.com/rainbow-me/rainbow/pull/7269)

### Fixed

- Use ignoreErrors instead of ignoreTransactions for error filtering in Sentry (https://github.com/rainbow-me/rainbow/pull/7212)
- Handle swaps with multiple inputs/outputs in history (APP-3447) (https://github.com/rainbow-me/rainbow/pull/7131)
- Add missing timestamps on custom breadcrumbs in Sentry (https://github.com/rainbow-me/rainbow/commit/4c03399f04b3341305f15339af4aa98400f46e57)
- Prevent platform splitting of captureMessage issues in Sentry (https://github.com/rainbow-me/rainbow/pull/7221)
- Add missing timestamps on custom breadcrumbs in Sentry (https://github.com/rainbow-me/rainbow/pull/7222)
- Fix Android font rendering and share functionality (https://github.com/rainbow-me/rainbow/pull/7199)
- Only retry E2E tests on CI (https://github.com/rainbow-me/rainbow/pull/7234)
- Suppress non-actionable rainbowFetch errors in Sentry (https://github.com/rainbow-me/rainbow/pull/7229)
- Prevent Metro from refreshing on ios/android folder changes (https://github.com/rainbow-me/rainbow/pull/7235)
- Remove rainbow-scripts from watchman ignore (https://github.com/rainbow-me/rainbow/pull/7255)
- Fix transaction not found Sentry noise during pending transaction polling (https://github.com/rainbow-me/rainbow/pull/7248)
- Allow private key import over damaged seed wallet (APP-3443) (https://github.com/rainbow-me/rainbow/pull/7254)
- Prevent backup sheet from showing over notification permissions (https://github.com/rainbow-me/rainbow/pull/7227)
- Fix crash in AppInstallInfo when iOS sync method returns true (https://github.com/rainbow-me/rainbow/pull/7264)
- Align E2E builds with production by disabling dev mode (https://github.com/rainbow-me/rainbow/pull/7260)
- Fix debug key builds incorrectly classified as store installs in AppInstallInfo (https://github.com/rainbow-me/rainbow/pull/7265)
- Fix crash when viewing connected dapps in wallet-connect (https://github.com/rainbow-me/rainbow/pull/7270)

## [2.0.20](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.20)

### Added

- Polymarket block buy/sell when zero or not enough liquidity (https://github.com/rainbow-me/rainbow/pull/7151)
- Polymarket "in review" market label (https://github.com/rainbow-me/rainbow/pull/7152)
- Add icons for sports over/under markets (https://github.com/rainbow-me/rainbow/pull/7170)
- Polymarket midpoint live pricing support (https://github.com/rainbow-me/rainbow/pull/7164)
- Use midpoint pricing for moneyline ratio bar (https://github.com/rainbow-me/rainbow/pull/7165)
- 7702 delegation, atomic swaps (https://github.com/rainbow-me/rainbow/pull/7157)

### Changed

- Remove unused debug utilities (https://github.com/rainbow-me/rainbow/pull/7144)
- Remove dead test files and orphaned test helper (https://github.com/rainbow-me/rainbow/pull/7148)
- Move rainbow-fetch to framework/data/http (https://github.com/rainbow-me/rainbow/pull/7145)
- Move styled-thing to framework/ui (https://github.com/rainbow-me/rainbow/pull/7147)
- Move safeMath to framework/core (https://github.com/rainbow-me/rainbow/pull/7146)
- Remove deprecated sentry breadcrumb utils (https://github.com/rainbow-me/rainbow/pull/7158)
- Remove unused ActionCard component (https://github.com/rainbow-me/rainbow/pull/7159)
- Refactor market and team fallback colors selection (https://github.com/rainbow-me/rainbow/pull/7122)
- Update react-native-view-shot to 4.0.3 and remove patch (https://github.com/rainbow-me/rainbow/pull/7126)
- Upload AWS Device Farm logs as GitHub artifacts (https://github.com/rainbow-me/rainbow/pull/7156)
- Remove IS_TEST hacks from Swap components (https://github.com/rainbow-me/rainbow/pull/7154)
- Remove unused AirdropSection component and store (https://github.com/rainbow-me/rainbow/pull/7160)
- Enforce TS are imported with annotation (https://github.com/rainbow-me/rainbow/pull/7161)
- Import types with annotation in VSCode(Cursor) (https://github.com/rainbow-me/rainbow/pull/7162)
- Remove barrel import of date-fns to reduce bundle size (https://github.com/rainbow-me/rainbow/pull/7166)
- Remove unused DraggableFlatList and AnimatedFlatList components (https://github.com/rainbow-me/rainbow/pull/7169)
- Remove unused AllocationBreakdown component and i18n keys (https://github.com/rainbow-me/rainbow/pull/7168)
- Organize app-icon into type directories (https://github.com/rainbow-me/rainbow/pull/7167)
- Bump iOS and Android to v2.0.20 (https://github.com/rainbow-me/rainbow/pull/7176)
- Convert ImgixImage from class to function component (https://github.com/rainbow-me/rainbow/pull/7153)
- Remove unused BackupRainbowButton component (https://github.com/rainbow-me/rainbow/pull/7178)
- Add AGENTS.md for AI coding agent context (https://github.com/rainbow-me/rainbow/pull/7175)
- New Crowdin updates (https://github.com/rainbow-me/rainbow/pull/7163)
- Remove unused BottomSheetBackground component (https://github.com/rainbow-me/rainbow/pull/7180)
- Normalize lockfile and project for Xcode 26 + Ruby 3.4.8 (https://github.com/rainbow-me/rainbow/pull/7182)
- Remove 13 unused devDependencies (https://github.com/rainbow-me/rainbow/pull/7183)
- Move dev-only packages out of runtime dependencies (https://github.com/rainbow-me/rainbow/pull/7184)
- Upgrade Node.js from 18 to 22 LTS (https://github.com/rainbow-me/rainbow/pull/7181)
- Migrate from @gelatonetwork/relay-sdk to @gelatocloud/gasless (https://github.com/rainbow-me/rainbow/pull/7179)
- Update TypeScript to 5.9.3 and fix type errors (https://github.com/rainbow-me/rainbow/pull/7155)
- Remove unused @ethersproject/random (https://github.com/rainbow-me/rainbow/pull/7186)
- Remove unused @ethersproject/solidity (https://github.com/rainbow-me/rainbow/pull/7187)
- Remove unused @walletconnect/legacy-utils (https://github.com/rainbow-me/rainbow/pull/7188)
- Remove unused react-native-section-list-get-item-layout (https://github.com/rainbow-me/rainbow/pull/7189)
- Remove unused react-style-proptype (https://github.com/rainbow-me/rainbow/pull/7190)
- Remove noop string.fromcodepoint (https://github.com/rainbow-me/rainbow/pull/7191)
- Drop @react-native/metro-config from runtime deps (https://github.com/rainbow-me/rainbow/pull/7192)
- Remove remote cards feature (https://github.com/rainbow-me/rainbow/pull/7201)
- Smart wallet delegation translations (https://github.com/rainbow-me/rainbow/pull/7196)
- Remove dead code from src/helpers and src/components (https://github.com/rainbow-me/rainbow/commit/ffbacc32a7ca807608061553ec166f03e3b89df7)
- Remove koth points multiplier (https://github.com/rainbow-me/rainbow/pull/7208)

### Fixed

- Fix android performance test (https://github.com/rainbow-me/rainbow/pull/7150)
- Resolved outcomes displayed twice when all outcomes resolved (https://github.com/rainbow-me/rainbow/pull/7177)
- Handle DepositQuoteStatus.Error in deposit quote flow (https://github.com/rainbow-me/rainbow/pull/7193)
- Transaction fixes, 7702 cleanup (https://github.com/rainbow-me/rainbow/pull/7200)
- Resolve startup race dropping identify traits (https://github.com/rainbow-me/rainbow/pull/7207)
- Correct allowance target handling for wrap/unwrap (https://github.com/rainbow-me/rainbow/pull/7210)

## [2.0.19](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.19)

### Added

- Feat: add stripe f2c (#7039)
- New Crowdin updates (#7040)
- New Crowdin updates (#7115)
- Feat: add search header to perps/prediction flows token selector (#7098)
- Feat: swap limit approvals (#7018)
- Feat: atomic swaps (#6975)
- Feat: delegation revoke sheets, confirmations (#7014)
- Feat: delegation wallet management/preferences (#7015)
- Feat: delegation developer settings (#7016)

### Changed

- Use feature flag for swap estimated rewards (#7066)
- Bump iOS and Android to v2.0.19 (#7065)
- chore: fix lint on CI (#7068)
- Move opacity util to dedicated file (#7069)
- Refactor(framework): move actionsheet utility to framework directory (#7070)
- chore: remove dead reference to old store review module (#7084)
- chore: remove unused device id custom module (#7086)
- chore: remove src/utils/\*\* barrel files (#6986)
- chore: remove src/hooks/\*\* barrel files (#6987)
- chore: remove dead JS components and exports (#7091)
- chore(floating-emojis): remove noop wrapperProps from CopyFloatingEmojis (#7092)
- chore(e2e): temp disable SwapERC20Transaction flaky test (#7100)
- chore(ButtonPressAnimation): remove noop pointerEvents props (#7094)
- chore: temporary disable circular dependency check (#7110)
- refactor: move GestureHandlerButton to shared components (#7099)
- chore(CI): bump iOS build timeout to 45 minutes (#7109)
- chore(deps): upgrade react-native-mmkv to v4 (#7106)
- chore: remove custom start time module (#7083)
- chore: remove vestigial WalletConnect row from Activity tab (#7114)
- refactor: move shared border and separator constants to styles/constants (#7101)
- chore: remove custom native theme module (#7085)
- refactor: extract token search input and button (#7093)
- chore: remove custom testflight module (#7082)
- chore: remove dead ChartExpandedState and transitive dependencies (#7116)
- chore(ButtonPressAnimation): fix caller type mismatches ahead of moduleSuffixes (#7117)
- chore(ios): migrate ImageNotification extension from ObjC to Swift (#7104)
- Migrate useAnimatedGestureHandler to RNGH v2 Gesture API (#7105)
- chore: resolve remaining type mismatches from moduleSuffixes (#7123)
- chore(CopyTooltip): remove dead activeOpacity prop (#7124)
- refactor(ButtonPressAnimation): unify platform types into shared interface (#7125)
- chore(tsconfig): enable moduleSuffixes for platform-aware type resolution (#7127)
- chore(ci): add checkJs error baseline to gate JS type regressions (#7128)
- chore(ci): enable detection of broken imports in JS files (#7129)
- chore: remove dead ShowcaseSheet and RecyclerAssetList v1 (#7130)
- chore: upgrade swap SDK to 0.41.0 and fix address type safety (#6971)
- chore(shim): resolve TS2866 global name conflict for Event import (#7133)
- docs(readme): restructure setup instructions with correct dependency order (#7134)
- chore: remove src/components/\*\* barrel files (#6988)
- chore: remove src/entities/index.ts barrel file (#6994)
- refactor: group app-icon domain into src/features/app-icon (#7132)
- chore: pin Ruby 3.4.8 and fix local setup prerequisites (#7136)
- docs(readme): restructure setup by target platform and fix Android setup gaps (#7138)
- refactor: move wallet initialization before WalletScreen navigation (#7090)
- chore(deps): migrate from react-native-linear-gradient to expo-linear-gradient (#7103)
- chore: delegation sdk, service injection (#7017)
- refactor: transaction simulation uniformity (#7019)
- Integrate with latest delegation SDK (#7135)
- Harden and consolidate legacy gas checks (#7157)

### Fixed

- Fix Android build.gradle crash on empty .env values (#7067)
- Clicking on available polymarket balance navigates to PM portfolio (#7089)
- Fix(e2e): update Discover test for rnbw rewards screen (#7097)
- Fix(NetworkSelectorButton): restore missing tap target padding (#7096)
- Fix(haptics): derive HapticFeedbackType from react-native-haptic-feedback (#7095)
- Fix(RequestVendorLogoIcon): fix broken initials fallback from barrel removal (#7113)
- Fix(ImportOrWatchWalletSheet): restore missing watchWallet analytics on button tap (#7119)
- Fix(ButtonPressAnimation): restore broken scaleTo on 5 call sites (#7118)
- Fix: prevent account balance updates on predictions new position sheet (#7121)
- Fix: predictions initial markets to show logic (#7120)
- Fix(gradient): correct 135deg angle conversion for expo-linear-gradient (#7141)
- Fix: adopt expo-linear-gradient (#7157)

## [2.0.18](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.18)

### Added

- Add dependency cycles check (https://github.com/rainbow-me/rainbow/pull/6984)
- Add Stripe as a fiat provider (https://github.com/rainbow-me/rainbow/pull/6982)
- Add debug info to feedback emails (https://github.com/rainbow-me/rainbow/pull/7056)
- Add category selection to support email flow (https://github.com/rainbow-me/rainbow/pull/7063)
- RNBW realtime rewards & airdrop claiming (https://github.com/rainbow-me/rainbow/pull/7011)

### Changed

- Remove unused skia-cards discover entry points (https://github.com/rainbow-me/rainbow/pull/6983)
- Remove stale duplicate PR template (https://github.com/rainbow-me/rainbow/pull/7003)
- Remove orphaned Jest mocks and disabled test files (https://github.com/rainbow-me/rainbow/pull/7004)
- Remove unused Buck build system remnants (https://github.com/rainbow-me/rainbow/pull/7005)
- Remove unused Detox artifacts (https://github.com/rainbow-me/rainbow/pull/7006)
- Remove unused cspell.json (https://github.com/rainbow-me/rainbow/pull/7007)
- Bump iOS and Android to v2.0.18 (https://github.com/rainbow-me/rainbow/pull/7010)
- Remove global console override caused by rn-nodeify (https://github.com/rainbow-me/rainbow/pull/7008)
- Consolidate logic to show Fiat Provider list items (https://github.com/rainbow-me/rainbow/pull/6981)
- Migrate f2c api from gretchen (https://github.com/rainbow-me/rainbow/pull/7021)
- Remove react-native-redash patch (https://github.com/rainbow-me/rainbow/pull/7025)
- Remove react-native-screen-corner-radius patch (https://github.com/rainbow-me/rainbow/pull/7024)
- Forbid barrel files (index.ts) (https://github.com/rainbow-me/rainbow/pull/7026)
- Expand allowed bash commands (https://github.com/rainbow-me/rainbow/pull/7027)
- Crowdin translations for prediction markets (https://github.com/rainbow-me/rainbow/pull/6941)
- Regenerate Podfile.lock for react-native-screen-corner-radius 0.2.3 (https://github.com/rainbow-me/rainbow/pull/7050)
- Auto-run allow-scripts via Yarn plugin (https://github.com/rainbow-me/rainbow/pull/7048)
- Remove unused getExchangeIconUrl (https://github.com/rainbow-me/rainbow/pull/7057)

### Fixed

- Remove dependency cycle in polymarket to avoid crashes (https://github.com/rainbow-me/rainbow/pull/6985)
- Fix crash with new f2c provider (https://github.com/rainbow-me/rainbow/pull/7022)
- Support email flow broken on Android 11+ (https://github.com/rainbow-me/rainbow/pull/7053)
- iOS driver timeout causing cascading test failures (https://github.com/rainbow-me/rainbow/pull/7058)
- Update Anvil fork block to fix swap test flakiness (https://github.com/rainbow-me/rainbow/pull/7060)
- Broken balance validation in SwapERC20Transaction test (https://github.com/rainbow-me/rainbow/pull/7061)

## [2.0.17](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.17)

### Added

- Add Polymarket integration for predictions (https://github.com/rainbow-me/rainbow/pull/6946)
- Improve Polymarket integration (https://github.com/rainbow-me/rainbow/pull/6969)

### Changed

- Improve Node.js setup instructions (https://github.com/rainbow-me/rainbow/pull/6964)
- Bump iOS and Android to v2.0.17 (https://github.com/rainbow-me/rainbow/pull/6966)
- Remove react-native-safe-area-view dependency (https://github.com/rainbow-me/rainbow/pull/6977)
- Move getSquirclePath util to design system (https://github.com/rainbow-me/rainbow/pull/6968)

### Fixed

- Fix dapp browser messaging race condition (https://github.com/rainbow-me/rainbow/pull/6958)
- Update rockjs iOS action to fix simulator tophat builds (https://github.com/rainbow-me/rainbow/pull/6957)
- Fix iOS e2e CI stability (https://github.com/rainbow-me/rainbow/pull/6976)
- Improve damaged wallet error handling (https://github.com/rainbow-me/rainbow/pull/6935)

## [2.0.16](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.16)

### Added

- Polymarket fixes and Android implementation (https://github.com/rainbow-me/rainbow/pull/6961)

## [2.0.15](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.15)

### Added

- Polymarket on iOS (https://github.com/rainbow-me/rainbow/pull/6961)

## [2.0.14](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.14)

### Added

- Add Mog app icon (https://github.com/rainbow-me/rainbow/pull/6947)

### Changed

- Bump iOS and Android to v2.0.14 (https://github.com/rainbow-me/rainbow/pull/6945)

## [2.0.13](https://github.com/rainbow-me/rainbow/releases/tag/v2.0.13)

### Changed

- Remove NFT offers section (https://github.com/rainbow-me/rainbow/pull/6929)
- Bump iOS and Android to v2.0.13 (https://github.com/rainbow-me/rainbow/pull/6944)

### Fixed

- Fix issue where password manager won't save the password after backup (https://github.com/rainbow-me/rainbow/pull/6923)
- Fix perps trade executed at formatting (https://github.com/rainbow-me/rainbow/pull/6943)

## [2.0.12] (https://github.com/rainbow-me/rainbow/releases/tag/v2.0.12)

### Added

- APP-2844: Activity goldsky (https://github.com/rainbow-me/rainbow/pull/6897)
- Allow running e2e or perf tests with issue comment (https://github.com/rainbow-me/rainbow/pull/6937)

### Changed

- Bump iOS and Android to v2.0.12 (https://github.com/rainbow-me/rainbow/pull/6932)
- Filter rETH from positions and add comprehensive test coverage (https://github.com/rainbow-me/rainbow/commit/b0da9981cf2d0927dfb5f6cde1590cdd7a862bf9)
- Filter non USDC collateral HIP-3 markets (https://github.com/rainbow-me/rainbow/pull/6939)
- New Crowdin updates (https://github.com/rainbow-me/rainbow/pull/6900)

### Fixed

- APP-3203: Fix android position overflow (https://github.com/rainbow-me/rainbow/pull/6927)
- Fix hyperliquid token symbol metadata lookup (https://github.com/rainbow-me/rainbow/pull/6934)
- Fix sheet dismiss gesture on iOS (https://github.com/rainbow-me/rainbow/pull/6936)
- APP-3216: Fix double alert on duplicate watch wallet (https://github.com/rainbow-me/rainbow/pull/6928)
- Fix SkiaBadge clipping issue (https://github.com/rainbow-me/rainbow/pull/6930)

## [2.0.11] (https://github.com/rainbow-me/rainbow/releases/tag/v2.0.11)

### Added

- Add perps trade details sheet (https://github.com/rainbow-me/rainbow/pull/6907)
- Add perps trade history screen (https://github.com/rainbow-me/rainbow/pull/6896)
- Add perps market sort order and view all (https://github.com/rainbow-me/rainbow/pull/6908)
- Add estimated PnL to trigger order card (https://github.com/rainbow-me/rainbow/pull/6914)
- Add support for Hyperliquid HIP-3 markets (https://github.com/rainbow-me/rainbow/pull/6916)
- Add perps add to position sheet (https://github.com/rainbow-me/rainbow/pull/6921)

### Changed

- Bump iOS and Android to v2.0.11 (https://github.com/rainbow-me/rainbow/pull/6922)

### Fixed

- Fix positions balance/value calculations and LST filtering (https://github.com/rainbow-me/rainbow/pull/6919)
- Fix perps new features issues (https://github.com/rainbow-me/rainbow/pull/6925)

## [2.0.10] (https://github.com/rainbow-me/rainbow/releases/tag/v2.0.10)

### Fixed

- Fixed positions balance/value calculations, LST filtering (#6919)

### Internal

- Version bump swaps sdk to v0.39.0 (#6917)
- Bump swaps sdk version to v0.38.0 (#6915)

## [2.0.9] (https://github.com/rainbow-me/rainbow/releases/tag/v2.0.9)

### Added

- Expanded Positions support for Defi protocols (#6885)

### Fixed

- Fixed webview provider injection on old Android versions
- Fixed keyboard issue with iOS 26 in send form (#6903)
- Fixed incorrect navigation when new perp creation is dismissed (#6902)
- Fixed Android keyboard height on import wallet screen (#6890)

### Internal

- Defi positions migration to ListPositions endpoint (#6885)

## [2.0.8] (https://github.com/rainbow-me/rainbow/releases/tag/v2.0.8)

### Added

- Add Chonks icon (#6899)
- Rainbow referral code setting (#6895)
- Perps chart indicators (#6891)

### Changed

- i18n string updates (#6862)
- Remove the "Next Drop" card from points screen (#6873)

### Fixed

- Fixed network selector edit button (#6901)
- Various perps fixes (#6888)
- Fixed broad internal network filtering (#6877)
- ENS fixes (#6851)
- Prevent calling `GetAssetUpdates` with no address (#6887)
- Prevent KOTH header from hiding when top token has no coin icon (#6883)
- Time to sign fixes & improvements (#6886)

### Internal

- Use commit hash instead of tags for github actions (#6872)
- Migrate from `useWorkletCallback` (#6738)
- Update check-lockfile.sh (#6761)
- Fixed perf report styling for fps (#6898)
- Fixed broken link to React Native Reanimated installation docs (#6719)

## [2.0.7] (https://github.com/rainbow-me/rainbow/releases/tag/v2.0.7)

### Added

- Visual indicators for token balance liquidity capping (#6874)

### Changed

- Make browser tab preview cleanup more robust (#6878)
- Bump iOS and Android to v2.0.7 (#6881)

### Fixed

- Fixed social link browser redirects, x/farcaster branding (#6865)
- Fixed bottom sheet issue for change wallet for Android (#6875)
- Fixed the close position button not showing when balance is 0 (#6882)

## [2.0.6] (https://github.com/rainbow-me/rainbow/releases/tag/v2.0.6)

### Added

- Implement Perps Feature (#6815)
- Updates to Perps Release #6876

### Changed

- Remove env log (#6870)
- Bump iOS and Android to v2.0.6 (#6871)

### Fixed

- Fixed sheet and text layout on Android (#6855)
- Fixed modal flick for contact (#6850)

## [2.0.5] (https://github.com/rainbow-me/rainbow/releases/tag/v2.0.5)

### Changed

- TL updates (#6846)
- Bump iOS and Android to v2.0.4 (#6867)
- Disable swap carret anim for e2e tests (#6858)

### Fixed

- Fix LiveTokenText color when changing app theme (#6859)

## [2.0.3] (https://github.com/rainbow-me/rainbow/releases/tag/v2.0.3)

### Added

- Hyperliquid charts (#6825)

### Changed

- Bump iOS and Android to v2.0.3 (#6856)
- CI Performance Improvments (#6734)
- Deprecate ens profile search in discover (#6827)
- Expanded i18n coverage (#6836)
- Refactor i18n typed api standardization (#6837)
- i18n updates (#6843)
- Derived store improvements (#6669)

### Fixed

- QR code scanner reliability fixes (#6686)
- Fixed done button spacing on settings (#6831)
- Fixed issue with e2e (#6838)
- Fixed missing padding under the wallet address in receive modal (#6832)
- Fixed locale re-render upon language switching (#6835)
- Switching wallets doesn’t reset the wallet balance page to the top (#6840)
- Scroll to top vs reseting the full list on account switching (#6844)
- Fixed done button truncation (#6841)
- Fixed navbar padding and color on Android (#6834)
- Fixed native asset wallet alignment in dapp browser control panel (#6826)
- Transactions fixes (#6845)
- Fixed iOS sheet handling, cleaned up Navigation types (#6807)

## [2.0.0] (https://github.com/rainbow-me/rainbow/releases/tag/v2.0.0)

### Added

- Live balances (#6750)
- King of the Hill (#6759)
- RainbowToasts (#6744)
- Rainbow Baggy app icon (#6810)
- Candlestick charts analytics (#6803)

### Changed

- Bump iOS and Android to v2.0.0 (#6806)
- Rewards claimables networks -> remote config & fix claim button position (#6795)
- Make splash screen self-contained on iOS (#6792)
- E2E CI V2 (#6713)
- Update RNEF to Rock (#6820)
- Patch reanimated to avoid using executeOnUIRuntimeSync (#6774)
- Removed lazyMount wrapper and related idle utilities (#6809)
- Use RNEF for CI iOS builds (#6798)

### Fixed

- Fixed gwei input text being cut off on android (#6800)
- Fixed restore arm64 as proper platform (#6791)
- Fixed navbar issues with pointer-events (#6801)
- Fixed activity list contract icon style (#6794)
- Fixed keyboard issue on SendAssetForm (#6802)
- Fixed issue with request type in activity list (#6805)
- Fixed in app browser padding for Android (#6813)
- Fixes to pending transaction watching (#6808)
- Live balances fixes (#6818)
- Fixed button placement and pressability on Android (#6821)
- Fixed pending transactions when multiple are added at once (#6822)
- Make project android 16kb compatible (#6804)
- Check amount regex vs ETH-card (#6819)

## [1.9.74] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.74)

### Added

- [e2e] erc20>native e2e swap (#6745)

### Changed

- New tab bar (#6767)
- Update to react-native 0.79 (#6607)
- Remove build artifacts from patch (#6779)
- Cache Intl instances and replace usages to toLocaleString (#6773)
- [e2e] Dont check initial theme state (#6777)
- Bump iOS and Android to v1.9.74 (#6784)

### Fixed

- [e2e] Enhance SendNft flow with retry logic for send action visibility (#6781)
- Bump turbo haptics to fix android crash (#6782)
- Fixed splash screen animation (#6787)
- Fixed P3 colors (#6790)
- Fixed podfile lock after turbohaptics update (#6789)
- Fixed e2e tests for bottom tab bar (#6785)

## [1.9.73] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.73)

### Changed

- Migrate NFTs to createQueryStore (#6649)
- Small cleanup on activity list (#6769)
- Bump iOS and Android to v1.9.73 (#6775)

### Fixed

- Cleaned up old react-query keys for legacy nft store (#6771)
- E2E Fix send button regex (#6768)
- E2E skip android backup flow (#6766)
- Fixed dapp unsupported network switch requests spam (#6772)
- Fixed discover bug with E2E (#6776)

## [1.9.72] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.72)

### Added

- Candlestick charts (#6659)
- ActivityList refactor - lazy mount + virtual list (#6706)
- Brody/cloud backups test (#6723)
- Run E2E tests on develop (#6743)
- Feature flag page view for KOTH (#6751)
- Candlestick chart integration (#6687)
- Candlestick charts data integration (#6724)
- Live tokens (#6626)

### Changed

- E2E Unwrap test (#6720)
- Run e2e android tests on github runner (#6712)
- Bump iOS and Android to v1.9.72 (#6742)
- Improve google sign in in e2e tests (#6747)

### Fixed

- Fixed ERC20 Token Transfer Stuck on "Loading" (#6721)
- Fixed yarn android launching the activity v2, remove uninstall (#6728)
- Fixed text input issues on Android (#6716)
- Fixed ios e2e Discover test failing (#6746)
- Fixed keyboard issue on android (#6748)
- Fixed and run wallet connect test (#6741)
- Fixed E2E calculate bottom inset w/ screen height vs window height (#6753)
- Fixed E2E retry the failing block (#6754)
- Fixed failing iOS builds by using sentry token from secrets (#6758)
- Fixed activity list scrolling down after switching wallets (#6749)
- Small live pricing fixes (#6762)
- Fixed equality function usage for useListen on balance section (#6765)
- Fixed enable Swap Fees for TestFlight (#6764)
- Fixed prevent ProfileScreen Bottom Sheet View (#6770)

## [1.9.71] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.71)

### Added

- Added execution and validation to L1 swaps test (#6636)
- Added search bar to network selector (#6660)
- Execute swap on iOS e2e + Gas mocking (#6670)
- Added wrap test and go through settings flows (#6700)

### Changed

- Wallet state refactor from Redux to Zustand (#6564)
- Bump sentry (#6676)
- Bump fastlane version (#6682)
- Small swap input caret improvement + SafeMath optimizations (#6693)
- RainbowImage - unified image component for faster image loads (#6653)
- Bump iOS and Android to v1.9.71 (#6722)
- Cleanup wallet store further, improve types, speed and correctness (#6642)
- Disable react native performance in dev (#6715)

### Fixed

- Fixed incorrect ask of rainbow pin when backing up new wallet (#6675)
- Fixed adding to backup when creating a new secret phrase (#6673)
- Fixed backup when using rainbow PIN (#6679)
- Fixed token over fetching on position card (#6688)
- Fixed RN keychain crash on android api <= 29 (#6702)
- Fixed wallet loading bug on migration to new wallet store (#6705)
- Fixed incorrect rainbow pin prompt on backup restore (#6717)
- Nate/christian wallet store fixes (#6729)
- Fixed import bugs - blur after focusing seed input (#6733)
- Fixed keychain reset not resetting wallet state (#6740)

## [1.9.70] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.70)

### Changed

- Bump iOS and Android to v1.9.70 (#6701)

### Fixed

- Change removed private api access for button gesture (#6718)

## [1.9.69] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.69)

### Changed

- Bump iOS and Android to v1.9.69 (#6691)

### Fixed

- Revert Fix yarn android launching the activity (#6697)

## [1.9.68] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.68)

### Added

- E2E Send Transactions (#6623)
- Add useListen, new query store options (#6625)
- yaml linting on commit (#6648)
- E2E Send NFT flow (#6646)
- Add createDerivedStore (#6652)

### Changed

- E2E EditContact flow (#6624)
- E2E retry wrap (#6638)
- E2E Update blacksmith runner to 2404 (#6643)
- E2E tests for import secret and basic settings flows (#6614)
- E2E Enhance Anvil E2E Transaction Handling & Display (#6654)
- Improve RainbowError toString to show cause toString (#6658)
- Bump iOS and Android to v1.9.68 (#6661)
- E2E Add timeout to android e2e tests (#6668)

### Fixed

- Cannot Copy Message Details Fix (#6644)
- E2E fix hanging tests (#6650)
- Don't run sentry gradle plugin for debug builds (#6621)
- Invalidate interactionsCountQueryKey cache on send (#6665)
- Codified android app link intent filter matching (#6596)
- Fixed layout for swaps gas menu / remove the priority fee for L2s that don't use it (#6667)
- Make the fiat onboarding links open in a safari web view context (#6662)
- KOT small loading logic fix (#6674)
- Fix yarn android launching the activity (#6678)
- Fix backup stuck in syncing state (#6681)
- Fix saving SVG NFTs (#6677)

## [1.9.67] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.67)

### Added

- Add tracking of how often "Insufficient ETH" error message is returned (#6590)
- Prince of hill (#6575)
- New Maestro E2E CI pipeline (#6478)
- Wire up market stats on the expanded state for Rainbow-created tokens (#6597)
- Add tracking for wallet screen pull to refresh (#6608)
- Add clearKeychain for Maestro tests (#6600)
- Implement subscript notation for charts with more than 8 magnitude decimals (#6558)
- Add Token Creator to Expanded State (#6612)

### Changed

- Remove app store review pre-prompt & ask more often (#6569)
- Changed the RainbowError constructor to be slightly different than the normal Error constructor (#6557)
- RecyclerListView cleanup (#6521)
- Adjust query store's internal set usage to cover all enabled changes (#6591)
- Changed height of pkey box (#6585)
- Convert Navigation Stack + ExplainSheet to Typescript (#6566)
- Update the Readme to specify the version of Node required (#6601)
- Update AndroidManifest.xml (#6598)
- Bump react-native-keychain from 8.0.0 -> 10.0.0 (#6592)
- Boot time improvements, lazy tab loading (#6583)
- Eliminate unnecessary steps from the workflow. (#6617)
- Make sure e2e doesn't run on draft and run unit test on Blacksmith.sh (#6629)
- Bitrise cleanup (#6628)
- Update king of the hill types (#6634)
- Remove duplicated NFT data & fix SVG NFTs (#6619)

### Fixed

- Fix sourcemaps and debug files for Sentry Expo (#6568)
- Fix walletconnect error sheet overflow (#6577)
- Fix wallet screen layout shift (#6584)
- Fixed object selectors that don't use shallowEqual (#6593)
- Account for '1 hour' in formatDate (#6595)
- Fix airdrop recipient input logic (#6599)
- Fix e2e tests (#6602)
- Fixed a runnable call crash when rainbow enters the background while trying to dismiss the splash screen (#6603)
- Fix error when creating wallet (#6610)
- Fix MarketStatsCard hooks error (#6611)
- Fix crash when entering into restore sheet (#6609)
- Fix LP Fees shown currency amount (#6605)
- Fix profile sheet infinite importing portal (#6616)
- Fix lint error (#6620)
- Fix e2e ios tests (#6613)
- Fix keychain biometric prompts on Android (#6631)
- Update Fastfile match action flag from force to readonly to fix builds (#6655)
- Use system PIN prompt when possible on Android (#6645)

## [1.9.66] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.66)

### Added

- Added History section to expanded state (#6535)
- Added vscode formatting settings (#6552)
- Added tracking of "Verified Assets" swaps to Amplitude (#6544)
- Added tracking of "Quick Buy" swaps to Amplitude (#6545)
- Implement infinite NFT cache time (#6586)
- Added Rainbow LP Fee Creator Claimables v1.1 (#6580)

### Changed

- Bumped swaps to 0.36.0 (#6539)
- Degen mode on by default + review button in degen mode (#6530)
- Cleaned up some unused deps (#6546)
- Moved rest of deprecated analytics to v2 (#6548)
- Bumped iOS and Android to v1.9.66 (#6559)
- Refactored performance tracker & add app startup report (#6551)

### Fixed

- Fixed chart Y overflow caused by isFlatDetection (#6549)
- Set ENS airdrop address as invalid if ENS address resolution fails (#6554)
- Fixed ClassCastException: java.lang.Double cannot be cast to java.lang.String (#6543)
- Fixed broken unpinning for some tokens auto-pinned from token launcher (#6560)
- Fixed logic for "First time send" that we show in Send flow (#6555)
- Fixed analytics missing conversions (#6565)
- Properly append referrer fingerprint during speed up (#6561)
- Fixed expanded State History spacing off on Android (#6579)
- Fixed long symbol overflow (#6582)
- Swaps fixes (#6573)

## [1.9.65] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.65)

### Added

- Rainbow Creator LP Fee Claimables V1 (#6534)

### Changed

- Update testID placement for fast currency selection row (#6532)
- Prevent analytics from logging in CI (#6536)
- Bump iOS and Android to version 1.9.65 (#6538)
- Remove old search resource in favor of searchV2 resource (#6464)
- Add pulsing dot to end of price charts (#6542)

### Fixed

- Fix chart pathing for low cap coins and stablecoins (#6533)
- Fix airdrops card number formatting (#6537)
- Fixed Invariant Violation, Invalid URL: should be a string (#6541)
- Fix chart Y overflow caused by isFlatDetection (#6549)

## [1.9.64] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.64)

### Added

- Readable TL Error Alerts (#6510)
- chore: i18n updates (#6531)

### Changed

- Bumped iOS and Android to v1.9.64 (#6519)
- Published token-launcher v0.1.0 on npm (#6522)
- Rework query store enabled handling (#6483)
- Remove twitter post bonus points (#6527)
- In app linking (#6444)

### Fixed

- runtime errors fixes and improvements (#6504)
- Fix offline detection and logging (#6523)
- Token Launcher fixes (#6524)

## [1.9.63] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.63)

### Changed

- Bumped iOS and Android to v1.9.63 (#6518)
- Bumped Swaps SDK (#6517)

### Fixed

- Fix Warpcast icon clipping and input validation (#6516)

## [1.9.62] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.62)

### Added

- Add coin flip animation, Skia utils, color worklets (#6486)
- Add Skia cards, new ftl sheets (#6487)
- FTL claims section (#6497)
- Main ftl flow (#6495)

### Changed

- Migrates from react-native-community/blur to react-native-blur-view, which supports iOS blur gradients (#6488)
- Updated TL abi (#6500)
- TL cleanup and expanded state claims (#6501)
- Improved claim flow and adjusted coin icon animation display conditions (#6503)
- Reset cache timing and activity tweaks (#6506)
- Bumped swaps sdk to 0.33 (#6512)
- Version bump to 1.9.62 (#6515)

### Fixed

- Resolves the conflict happening with react-native-dotenvs and xcconfigs (#6477)
- Added missing subtitle prop to LabelContent and corrected optional types (#6509)
- TL Android nit fixes (#6505)
- Prevent expanded state crash (#6513)
- Use target address from swap (#6514)
- Ftl links fixes (#6511)

## [1.9.60] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.60)

### Added

- Network Switcher Implementations (#6466)

### Changed

- Moved lastNetworks reference into both selectors so we update when the selector reference changes (#6465)
- Use BE endpoints from dotenv (#6425)
- Addys refactor (#6472)
- Swaps search optimizations (#6384)
- Bumped provider and regen inpage (#6476)

### Fixed

- Fixed address and ens names cut off in send flow on Android (#6461)
- Fixed when the IDFA prompt should show (#6469)
- Manually added necessary device info for amplitude to trade android devices (#6462)
- Fixed open in Rainbow on safari on iOS 18 (#6473)
- Ensure env vars are defined when instantiating http client (#6474)
- Fixed an issue in gas estimation (#6475)

## [1.9.59] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.59)

### Added

- Added Query Store tests (#6445)
- Added performance tooling (#6449)

### Changed

- Migrated userAssets to createQueryStore (#6450)
- Updated swaps sdk to 0320 (#6451)

### Fixed

- Fixed an issue when entering a seed phrase manually with spaces (#6452)

## [1.9.58] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.58)

### Changed

- Expanded state phase 1 cleanup (#6422)
- Made improvements to store creator and createQueryStore (#6435, #6439)
- Bumped wallet connect dependency to latest version (#6434)

### Fixed

- Fixed an issue where the NFT expanded state floor price was displayed incorrectly (#6428)
- Fixed some issues related to discover search (#6427)
- Fixed issues around SafeMath (#6431)
- Fixed some issues around Rainbow Rewards bridge failures (#6433)

## [1.9.57] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.57)

### Fixed

- Improved swaps flow to ensure we're routing them through the appropriate flow (#6436)

## [1.9.56] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.56)

### Added

- Added better error handling on swaps flow with damaged wallets (#6398)
- Expanded state v2, phase 1 (#6332)

### Changed

- Implemented new logic for backup prompt (#6388)
- Bumped rudderstack (#6407)
- Enabled third party positions to be calculated in address summary (#6404)
- Query store optimizations (#6413)
- Updated discover search to v3 endpoint (#6394)
- Optimized backendNetworks store (#6409)
- We now prevent e2e flow to run while PRs are in draft mode (#6406)
- We’ve bumped slippage from 2 to 5 except on the following networks; mainnet, polygon and BSC (#6419)
- Made significant improvements in the transaction handling architecture (#6390)
- Bumped react native image crop picker (#6430)

### Fixed

- Fixed a crash that was caused by improper error handling of cloud backup system
- Fixed an issue where on some Android devices the wallet UX navigation wasn’t scrollable (#6393)
- Fixed an issue where the wrong native asset was being displayed on SignTransactionSheet (#6395)
- Fixed inconsistencies between swaps store slippage and shared value (#6399)
- Fixed emoji size type which was causing a crash on Android (#6421)
- Fixed an issue with back up prompt not being shown on new wallet creation (#6423, #6426)
- Fixed a bug where the buy button on a native asset was disabled (#6429)

## [1.9.55] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.55)

### Changed

- Refactored our chain badge system to now come from backend (#6328)

### Fixed

- Fixed a bug with chain icon on trending tokens sort (#6410)
- Fixed a bug in wallet switcher on Android (#6412)

## [1.9.54] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.54)

### Changed

- Set the default cacheTime to 5 minutes (#6403)

### Fixed

- Nonce logic refactor which fixes base issues with pending transactions (#6402)

## [1.9.53] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.53)

### Added

- Added trending tokens flag to remote config (#6373)
- We are now tracking failed walletconnect requests (#6304)
- Wallet switcher v2 (#6318)
- Wallet Groups (#6314)
- Added a new zustand store creator to improve performance (#6325)

### Changed

- Made improvements to trending tokens/network switcher (#6372)
- Cleaned up swaps zustand selectors (#6355)
- Updated rainbow world app icon contract address (#6381)
- Improved on charts loading performance (#6387)
- Made many performance improvements in the app (#6376)

### Fixed

- Fixed broken e2e tests for backups (#6365)
- Fixed a bug where swap submit button would get stuck on fetching (#6382)
- Fixed failing transactions on virtuals.io in dapp browser (#6383)
- Fixed an issue where the Google OAuth prompt would be stuck in a loop on app launch (#6380)
- Fixed a bug where NFTs were not able to save to device (#6356)
- Fixed a bug where android wouldn't allow users to install redacted icon (#6389)
- Fixed a bug where long token names would cause an overlap over price data in trending tokens view (#6391)
- Fixed a bug where tapping on copy address on wallet screen on Android devices would cause a crash (#6392)

## [1.9.52] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.52)

### Fixed

- Fixed a bug where back up sheet kept showing for imported wallets (#6377)
- Fixed an issue with isSwappingToTrendingAsset flag not tracking events properly (#6378)
- Fixed an issue where the icon sheet was not showing up correctly, and we now prioritize back up sheet before the icon sheet (#6379)

## [1.9.51] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.51)

### Added

- Retrieve FID for wallet addresses (#6330)
- Network Expansion (#6334)
- Track token lists (#6303)
- Add default option to dropdown menu for sort (#6359)

### Changed

- User assets migration (#6038)
- Trending tokens polishes (#6331)
- Convert `networkColors` to backendNetworks (#6353)
- Trending tokens / network switcher cleanup (#6372)
- Backups V2 Follow-up Fixes / Improvements (#6213)
- Change logic around when to parse into our native formatter (#6360)
- Support only persisting when search query is undefined (#6358)
- Use positions value from summary for wallet balance (#6358)
- Remove zustand selectors that return objects (#6355)
- Add trending tokens flag to remote config.ts (#6373)
- Fix and others i18n (#6367)

### Removed

- Trending tokens + network selector + explain sheet remove local networks (#6367)

### Fixed

- Icons hotfixes (#6342, #6345)
- Selected state for network, timeframe, sort (#6352)
- Time filters and default to D3 (#6362)
- Network colors for network switcher (#6361)
- Prevent backup prompt from firing on import (#6364)

## [1.9.50] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.50)

### Fixed

- Fixed an issue with unlocking app icons (#6342, #6345)

## [1.9.49] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.49)

### Added

- Claim as X (#6193)
- NFT checker 2.0 (#6293)
- Added support for inkchain (#6323)

### Changed

- Improved nonce management logic for private mempool handling (#6277)
- Split e2e into parallel and serial flows to improve CI runs (#6317)
- Browser animation code cleanup (#6306)
- Converted network accessors to functions (#6219)
- Bumped nanoid from 3.3.7 to 3.3.8 in /src/design-system/docs (#6320)
- Updated default currentNonce value to -1 (#6324)
- Updated trending tokens query to support backend changes (#6312)
- Replaced node ack retires with a small delay (#6326)
- Updated swaps sdk (#6327)

### Fixed

- Fixed an issue with SignTransactionSheet not disabling button on authorization (#6242)
- Fixed an issue where the sticky header on the wallet screen couldn’t be tapped when scrolled down the page (#6309)
- Fixed a duplicate wallet initialization issue where initializeWallet was being called multiple times (#6310)
- Fixed an issue where the wallet height calculation caused a break in the wallet switcher list with wallets up to two accounts (#6315)
- Fixed a crash on develop regarding TextShadow (#6329)

## [1.9.48] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.48)

### Fixed

- Bumped persist version for positions query. Otherwise, app will crash when serving stale query that does not have new parser that guarantees non-null array fields (#6307)

## [1.9.47] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.47)

### Added

- Added react-native-turbo-haptics on both OS's (#6264)
- Added trending tokens query (#6288)
- Implemented active tab flag for dapp browser (#6279)
- Added translations for claimables, DeFi Positions, WC loading state and swaps v2 bridging (#6295)
- Added more analytics events for token details, erc20s and nfts (#6287)
- Added ability to deeplink to swaps (#6178)

### Changed

- Replaced custom native review module with expo-store-review (#6268)
- Updated mobile app's id'ing number of wallets to match BX (#6278)
- Dapp Browser upgrades (#6269, #6300)
- Enable third party defi positions & fix token list exclusion logic (#6299)

### Fixed

- Fixed a crash that would happen when attempting to swap tokens with 0 decimals (#6263)
- Fixed app store deep links in dapp browser (#6267)
- Fixed address searches on discover screen (#6272)
- Fixed wallet telemetry identify for analytics (#6258)
- Fixed a bug where users weren't able to open points breakdown from points screen (#6284)
- Fixed an issue where we showed NaN wallet balance (#6283)
- We now use MMKVObject initial value which fixes the empty default object being recreated (#6290)
- Fixed the issue where we weren't showing the ledger pairing sheet during swaps confirmation (#6275)
- Fixed build failures by using appstore connect key for CI (#6294)
- Fixed a race condition where the wallet list would be static and users couldn't scroll (#6286)
- Fixed lp badge gradient overflow and android shadows (#6296)

## [1.9.46] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.46)

### Changed

- Remove unused environment configurations (#6254)
- Added a null check guard to the claimable flow (#6257)

### Fixed

- Fixed an issue in our approve and swap flow that should help overall swap success (#6259)
- Changed the way we handle flashbots gas so less transactions should fail due to insufficent gas (#6265)

## [1.9.45] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.45)

### Added

- Upgraded to new notifications endpoint for notifications v2 (#6190, #6223, #6229, #6251)
- Added option to sort NFTs by ascending and descending (#6068)
- We added isHardwareWallet to swap analytic events (#6238)

### Changed

- Featured results now uses redirect_url for recents (#6203)
- Removed direct usage of web3Provider (#6200)
- Now using backend endpoint for determining output based quotes for Swaps v2 (#6212)
- We now navigate back to last screen after swap confirmation (#6207)
- ChainSelector row is now fixed at top of list in swaps v2 (#6206)
- Removed all of WC v1 (#6214)
- Removed unused references and did updates to ExplainSheet (#6222)
- Removed Swaps v1 code (#6181, #6250)
- Updated featured results to use native card styling (#6246)
- We now exclude hardware wallet related transactions from TTS tracking (#6247)
- We are now subtracting hidden assets from total wallet balances (#6205)
- We converted discover screen content to typescript (#6226)

### Fixed

- Fixed broken context menus on asset expanded state in search results (#6209)
- Fixed a bug with positions total value display (#6185)
- Fixed CI build issues (#6232, #6225, #6244, #6248)
- Fixed a crash with animated inputs (#6227)
- Fixed a bug where balance would show as NaN value (#6239)
- Fixed transaction details not showing native asset symbol but always showing ETH instead (#6245)
- Fixed a bug where an empty account balances prevents a swap from being done (#6243)
- Fixed a bug where Apecoin wasn’t being set as the inputAsset when set as the preferred network (#6252)
- Fixed a bug where change wallet sheet was missing balance value (#6253)

## [1.9.44] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.44)

### Fixed

- Fixed apechain using mainnet gas prices (#6220)

## [1.9.43] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.43)

### Added

- Added Apechain Support

## [1.9.42] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.42)

### Added

- Added comments watchdog to PRs in github to monitor spam (#6153)
- Added functionality to hide send button for assets that are not transferable (#6123)
- Implemented Zeego dropdown menus (#6143)
- Added a connecting toast for wallet connect connection sheet (#6197)

### Changed

- Converted our send flow to typescript (#6120)
- Updated Analytics (#6169, #6186, #6195)
- Made improvements to wallet connect approval/redirect sheet by converting to typescript (#6167)
- Migrated wallet connect to use WalletKit (#6163)
- Improvements to claim button (#6165)
- Updates to swaps v2 logic (#6171)
- Bumped walletkit to improve wallet connect connections (#6183)
- Removed transaction inconsistencies and improved type safety (#6137)
- Upgraded ledger to allow clear signing with updated firmware versions (#5966)
- Disabled one click auth on wallet connect (#6201)
- Enabled new features by default (#6192)

### Fixed

- Fixed CI pods to unlock if pod repo update fails (#6168)
- Fixed wallet connect v2 changeAccount issues (#6160)
- Fixed ApprovalSheet not using wallet connect v2 isScam flag (#6162)
- Fixed a bug with network expansion that caused discrepancies in swaps network switcher dropdown (#6149)
- Fixed a bug where NFT expanded state would cause a crash (#6115)
- Fixed an issue with MWP from not prompting if dapp metadata retrieval fails (#6164)
- Fixed an issue where users couldn’t open last weeks points breakdown from points screen (#6166)
- Fixed a crash on networks while attempting to connect to wallet connect dapp (#6176)
- Fixed a bug with claimables where data failed to update on app (#6182)
- Fixed a padding issue for importing ledger devices (#6187)
- Fixed a crash happening on swaps and also no local images being displayed (#6196)
- Fixed an issue with CI artifacts being stored with the same name (#6198)
- Fixed a bug where the gas button wasn't working to change gas speed (#6208)

## [1.9.41] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.41)

### Added

- Added support for typing into native inputs in swap (#6100)
- Implementation of claimables (#6140, #6141, #6138, #6146, #6155, #6158, #6159)

### Changed

- Updated arbitrum default back to mainnet for WC message signing (#6122)
- Bumped dependencies for xcode 16 compatibility (#6110)
- Bumped CI to work with xcode 16/ iOS 18 (#6129)
- Now using backend to omit certain defi positions from users wallet balance (#6103)
- We are now filtering out backend driven networks that are internal and not in production (#6148)

### Fixed

- Fixed Spindl featured image resolution on dapp browser (#6114)
- Fixed a bug where an error would occur during personal signing using MWP (#6142)
- Updated url navigation to fix a bug in dapp browser (#6150)
- Fixed a bug with improper gas fee calculation on mainnet (#6125)
- Fixed a crash on token search for newly added chains (#6147)

## [1.9.40] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.40)

### Fixed

- Fixed a bug with speed up and cancel (#6133)

## [1.9.39] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.39)

### Added

- Added rc-push script for release tracking and cleanup (#6088)
- Built the react query for addys claimables endpoint along with wallet screen UI (#6071)

### Changed

- Swaps performance improvements (#6050)
- Improved CI jobs for build and tests for Tophat (#6043, #6089)
- Removed some test env for some vars that aren’t needed anymore (#6077)
- userAssetsStore refactor (#6015)
- Bumped swaps sdk to 0.26 (#6098)
- Final implementation for network to chainId migration (#6039)

### Fixed

- Fixed swaps spec in e2e so that all assets balances will update correctly (#6060)
- Fixed an issue with charts where it was using USD for points instead of user’s selected currency (#6051)
- Fixed an issue on Android nav bar where it was covered by the systems navigation bar (#6053)
- Fixed e2e flakiness (#6084, #6090)
- Fixed an issue with opacity on mwp sign txn sheet (#6083)
- Fixed a crash that happened when searching input token in swaps (#6104)
- Fixed and issue with degen native asset address, degen ↔ wdegen (#6087, #6091)
- Fixed a crash on token details chart for cannot read property ‘y’ of undefined (#6009)
- Fixed issues with remote promo sheets (#6085)
- Fixed a bug on iOS 18 which caused context menu dismissals (#6112)
- Fixed a crash that was happening on send flow (#6116)
- Fixed a bug where the paste button was disabled on swaps flow for android devices (#6118)
- Fixed an issue where deleting a contact would cause loading issues on send flow (#6119)
- Fixed a bug where chainId wasn’t being passed in the dapp browser (#6121)

## [1.9.38] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.38)

### Fixed

- Added missing dapp metadata for certain eth actions (#6086)
- Fixed an issue where Polygon chainID was misconfigured causing some issues with users sends (#6093)
- Fixed and issue with wrong messages during MWP Flow (#6094)

## [1.9.37] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.37)

### Added

- Implement NFTs v2 Arc endpoint (#5973)
- Added mutation and queries needed for spindl integration (#6031)
- Added translations for degen mode and popular in rainbow (#6020)
- Added featured results to the dapp browser trending dapps section on the discover screen (#6046, #6049)
- Implemented perceived finality where a pending transaction is detected and confirmed, we are flagging the affected assets’ addresses and refetching updated user assets balances from BE (#6037)
- Implemented Mobile Wallet Protocol (#6061)
- Added ability to hide collectibles section (#6073)

### Changed

- Use chainId instead of network parts 1 and 2 (#5981, #5997)
- Shortened popular tokens list from 6 to 3 (#6028)
- Removed old logger and cleaned up logging (#6021)
- Added support for navigating to swap settings as a route (#6036)
- Upgraded some packages to the latest version (#6040)
- Cleaned up e2e on Android (#5970)
- Bumped WC and did some refactoring (#6047, #6064)
- Bumped webpack from 5.90.3 to 5.94.0 (#6048)
- Bumped fastlane (#6062)

### Fixed

- Fixed an issue on android where a user couldn’t access dexscreener in the dapp browser (#6003)
- Fixed Dapp Browser webview height on Android devices (#6004)
- Fixed Android button navigation colors (#6005)
- Fixed TokenToBuyList line break in search results when favoriting a token (#6002)
- Fixed a bug where the terminal UI for ETH rewards was missing (#6007)
- Fixed a bug where a user’s favorites wouldn’t migrate after updating app (#6029)
- Fixed an issue where we were not able to build android locally (#6027)
- Fixed a sentry error boundary crash where users would see the oops something went wrong message (#6044)
- Fixed an issue when certain sites won’t load if using the http prefix (#6054)
- Fixed an issue on ERC20 sends that would show contract address instead of recipient address (#6052)
- Fixed some crashes on PFP button, and send flow (#6063)
- Fixed a bug where WC was not confirming transactions (#6074)
- Fixed a bug where attempting to send an ENS caused a crash (#6075)
- Fixed a discrepancy where gas on l2s were showing higher in send flow than in swaps flow (#6076)
- Fixed a wrong ID being used for spindl integration (#6078)

## [1.9.36] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.36)

### Fixed

- Fixed Sentry logging issues (#6012, #6018, #6019)
- Fixed issue in swaps where certain errors were not being handled (#6017)
- Fixed a bug with wrapping and unwrapping ETH (#6022, #6026)
- Fixed a crash that was happening on asset balance (#6025)
- Fixed missing pricing on swaps (#6023)

## [1.9.35] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.35)

### Added

- Added translations for swaps v2, gas, backups and ETH rewards (#5980)
- Added a popular tokens section in swaps token search list (#5990)

### Changed

- Bump fast-xml-parser from 4.4.0 to 4.4.1 (#5965)
- Convert App.js => App.tsx (#5792)
- No longer have the restricted codeowners for reviews (#5991)
- Changed the trending Dapps section to backend endpoint (#5974)
- The default swap input currency is now the network with the most ETH (#5994)
- Design system improvements (#5984)
- Dapp browser improvements (#5978)
- Updated swaps SDK (#5996)
- Changed the fee domination from USD to actual payment token (#6000)
- Sentry bot resilience updates (#5995)

### Fixed

- Fixed a crash on an empty profile screen along with adding a placeholder for no transactions on activity screen (#5975)
- Fixed a bug where some tokens had a missing asset balance (#5998)
- Fixed account balance discrepancies in different places (#5959)

## [1.9.34] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.34)

### Added

- Added the ability to copy/paste swap inputs (#5938)
- Added tracking of critical errors to sentry (#5936)
- Added ability to open in Rainbow from mobile browsers (#5939)
- Added Degen mode to skip review sheet for swaps (#5933, #5963, #5969)
- Added ability to set max on a balance when tapping on badge (#5947)
- Added e2e coverage for manual wallet backups (#5913)
- Added a hold to swap button on swaps flow (#5920, #5976)
- Added a new section that shows the last three user swaps per chain (#5956)
- Added performance tracking on TimeToSign (#5962)

### Changed

- Disabled location APIs in VisionCamera since we don’t use location features (#5942)
- Removed FULL_SCREEN_INTENT permission from the manifest (#5955)
- App is now using different referrer for ETH rewards claims (#5954)
- Bumped Android dependencies (#5960)
- Updated Degen mode copy and enabled tracking (#5979)

### Fixed

- Fixed a crash on explainer sheet when there wasn’t a read more link (#5945)
- Fixed a bug where some bridges couldn’t be made due to gas (#5949)
- Fixed bugs around flipping logic in swap flow (#5948)
- Fixed issue where there would be a tab swipe from dapp browser on Android devices (#5964)
- Fixed a bug where one could proceed to review on a swap when they shouldn’t (#5967)
- Fixed favorites bugs on search list (#5972)
- Fixed bugs around copy and pasting (#5953)
- Fixed an old route that led to Swaps v1 (#5971)
- Fixed a bug that showed an empty space on token to buy list (#5983, #5989)
- Fixed issues when saving assets as favorites (#5972, #5982)

## [1.9.33] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.33)

## Fixed

- Fixed an issue where swaps / bridges could not be sent due to gas being incorrect (#5949)

## [1.9.32] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.32)

## Changed

- Updated audit issues for CI fixes (#5929)
- Improved decimal formatter functions (#5918)
- Simplified SwapInputController animated reaction logic for responding to input value changes (#5923)
- Updated the swap warning to be a derived value instead of an animated reaction (#5930)
- Cleaned up swapInputsController that had repeated logic around niceIncrementFormatter (#5931)
- Upgraded react-native-gesture-handler to v2.17.1 (#5925)
- Upgraded RN to v0.74.3 and bumped outdated packages (#5739)

## Fixed

- We’re now preventing a crash on remote cards code (#5924)
- Fixed an issue with the keyboard dismissing option to copy contract address or view on ehterscan from swaps search (#5908)
- Fixed a bug where changing output asset leads to a weird state (#5934)

## [1.9.31] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.31)

### Fixed

- fixed a bug causing assets in swap to sometimes not reflect your balance (#5919)
- removed the filtering out of the assetToSell from the currency lists which fixed a bug where ETH wasn't showing in output list (#5921)

## [1.9.30] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.30)

### Fixed

- Fixed a crash that would happen when attempting a max swappable amount (#5907)
- Fixed an issue where native network token was not at top of verified list (#5906)
- Fixed an issue when tapping swap button on Degen Token expanded sheet would cause a crash (#5910)
- Fixed broken searching of local and cross network search (#5912)
- Fixed an issue where we would do an uncessary approval when unwrapping WETH (#5911)

## [1.9.28] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.28)

### Changed

- rewards UI cleanup (#5896)
- e2e change of rerunning only failed tests (#5878)
- enable unit tests (#5874)
- rewards flag is now enabled by default (#5899)

### Fixed

- Fixed an issue where firebase wasn't working correctly on Android (#5898)

## [1.9.27] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.27)

### Added

- Added more analytics to our Dapp browser (#5755)
- Added e2e test for validating malicious Dapp warnings (#5764)
- Added more analytics for Swaps v2 (#5805)
- Use ens graph api key (#5848, #5882)
- ETH Rewards (#5866)

### Changed

- Improved performance by limiting Sentry tracking and NFT hooks (#5819)
- Migrate remote cards over to zustand (#5796)

### Fixed

- Fixed provider recursion bug where getProviderForNetwork was being repeatedly called (#5829)
- Fixed crashes to swaps v2 flows (#5839)
- Fixed a crash when attempting to swap on v1 (#5858)
- Fixed a bug where we weren’t taking l1 op gas fees into account for claimBridge (#5889)
- Fixed a bug where tapping swap button on token expanded state did not select the proper token (#5891)

## [1.9.25] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.25)

### Added

- Added IDFA check on app launch (#5653)
- Added parallel tests for e2e (#5786)

### Changed

- Changed the size of the coin icon (#5771)
- Updates to Swaps v2 (#5768, #5765, #5772, #5766, #5757, #5776, #5775, #5780, #5778, #5779, #5784, #5782, #5754, #5783, #5791, #5795)
- Bumped reanimated (#5683)

### Fixed

- Fixed a bug where incorrect data would show in pending transactions (#5777)
- Fixed a bug where the swap warning flashes when typing a larger number (#5769)
- Fixed UX on receive sheet QR Code (#5672)

## [1.9.24] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.24)

### Added

- Added new translations for various parts in the app (#5762)

### Changed

- Updated codeowners file (#5732, #5743)
- Swaps v2 updates (#5725, #5727, #5733, #5722, #5724, #5741, #5747, #5748, #5751, #5752, #5758, #5759, #5760)
- Increased timeout to open a new tab in dapp browser for promo cards (#5745)

### Fixed

- Fixed a bug where some mints with unknown price was showing as free (#5750)
- Fixed issues with NFTs causing crashes on some wallets (#5761)
- Fixed an issue where transaction sheet would show the Buy ETH button when the selected wallet already has ETH (#5763)

## [1.9.23] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.23)

### Added

- Added a new useSyncSharedValue hook that makes it easy to keep a shared value in sync with equivalently typed state (#5662, #5664)
- Implemented smaller state subscriptions for current zustand stores outside of the browser (#5661)
- Implemented dapp browser architecture (#5669, #5671)
- Handle web injection natively (#5677)
- Added a new zustand store creator called createRainbowStore (#5689)
- Added a new hook called useSharedValueState (#5698)
- Added new hooks for working with time in reanimated (#5699)
- Added documentation to reanimated hooks (#5701)
- Added new backend-provided explorer labels for swaps v2 (#5690)
- Added custom gas panel for swaps v2 (#5647)
- Added the ability for a user to name a newly created wallet group in backups flow (#5696)
- Added exchange rate bubble for swaps v2 flow on swap screen (#5723)
- Added privacy manifest (#5736)

### Changed

- Simplified logic for Rainbow fee display in review panel for swaps v2 (#5660)
- Upgraded swaps sdk to 0.19.0 (#5694)
- Moved around swaps functionality that were being used in other places (#5708)
- Swaps v2 re-architecture implementation (#5705)
- Migrated nft requests from nft proxy to nfts graphql endpoint (#5704)
- Bumped provider to improve connection flow to dapps and L2 connection issues (#5703)
- Integrated new arch into asset colors for swaps v2 (#5709)
- Improvements to swaps quote fetching (#5711)
- Replaced swaps redux reliant state with parity to browser extension (#5608)

### Fixed

- Fixed a bug where dapp connection warning was not being displayed (#5710)
- Fixed an issue where there’s no web3 provider injected on the current tab when doing an app cold start (#5663)
- Fixed a bug where Google login button wouldn’t load on certain sites (#5670)
- Fixed issues relating to account/network switching by refactoring AppSessionsStore to use RainbowStore (#5693)
- Fixed numerous issues that arose from dapp browser bug bash session (#5695)
- Fixed an issue with bridge assets and spacing between items for Swaps v2 (#5686)
- Fixed supporting chain Id’s matching behavior with browser extension (#5697)
- Fixed a bug where a newly created wallet with a custom name would have the address but not the custom name displayed in backups (#5692)
- Fixed UI bug where Learn More Backups sheet was clipped at the topped (#5687)
- Fixed a bug with favorites list on swaps v2 (#5659)
- Fixed issue with running e2e tests by disabling sentry (#5707)
- Fixed a bug where there weren’t any touch events executed on the webview (#5702)
- Fixed a bug with dapp browser open in new tab (#5688)
- Fixed a bunch of dapp browser bugs on Android devices (#5712, #5715)
- Fixed a bug with searching in dapp browser that now allows you to navigate to an exact URL instead of suggested (#5719)
- Fixed browser bugs and improved performance (#5721)
- Fixed a bug on account switching from control panel on browser (#5726)
- Fixed various bugs within the control panel on the browser (#5730, #5734, #5735)
- Fixed search logic and homepage empty state bugs on browser (#5737)
- Fixed an addys API error when no address is provided (#5729)
- Fixed a swaps bug where chainID was undefined (#5738)
- Fixed a crash when tapping settings while bridging in swaps flow (#5740)

## [1.9.22] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.22)

### Added

- Swaps v2 updates (#5601, #5635, #5632, #5630, #5643, #5648, #5650, #5649)
- We now show total USD value of wallet instead of just mainnet ETH balance inside the wallet switcher (#5631)

### Changed

- Updated booleans in remote config (#5627)
- Removed codepush and unused updates to token list (#5622)
- Copy update when sending on different networks (#5495)
- Updates to e2e (#5637)
- bumped sentry to latest sdk (#5640)
- Updated firebase to better support notifications deeplinks and Apple privacy warnings (#5636)

### Fixed

- Fixed an edge case in swaps v2 when choosing to swap assets (#5644)
- Fixed a bug where send sheet USD value was marked as ETH (#5665)
- Fixed crash when swapping Degen token to ProxySwap token (#5667)

## [1.9.21] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.21)

### Added

- Added support for other native currencies in transaction simulation sheet (#5585)
- implement gas estimations for swaps v2 (#5526)
- Add token search logic and ability to select assets for swaps v2 (#5547)
- Added warning for when price impact is unknown (#5597)
- Added a warning when user attempts to send to contract address (#5586)
- Added support for Degen chain (#5621)

### Changed

- Updated audit for dependencies (#5594, #5615, #5624)
- Bumped swaps SDK (#5583)
- Improved type checking and error handling on web preferences (#5607)
- Updated e2e test suite (#5558)
- Updated transaction request analytic events (#5589)
- Cleaned up file imports and duplicate types for swaps v2 (#5619)
- Improved Wallet Connect flow and added performance tracking (#5616)

### Fixed

- Fixed an issue with scrolltoindex firing on the last card dismissal (#5606)
- Fixed a bug where some NFTs won’t show up in wallet (#5537)
- Fixed an bug where non backed up wallets would show as backed up under certain conditions (#5593)
- Fixed dapp metadata issues regarding Zora mints (#5584)

## [1.9.20] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.20)

### Added

- Added pending transaction indicator on nav bar (#5529)
- Swaps v2 revamp work (#5536, #5538)
- Added wallet connect v2 sessions data to state dump (#5382)

### Changed

- e2e cleanup (#5540)
- NFT offers/mints gas estimation improvements (#5448)
- Removed Apollo client in favor of @/graphql (#5555)
- Refetch balances after a transaction is confirmed (#5551)
- Hide favorites on non mainnet assets (#5565)
- Updated transaction details sheet (#5535)
- Bump Rudderstack version to v1.12.12 (#5556)
- Backups v2 (#5310)

### Fixed

- Fixed a crash that happened when tapping settings button on develop (#5544)
- Fixed token metadata issues for searching by contract address in discover (#5563)

## [1.9.19] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.19)

### Added

- Added Blast to simplehash (#5492)
- Initialize new swaps configuration (#5498)
- Initial swaps work (#5500)

### Changed

- Swipe navigator performance refactor (#5479)
- Transaction and assets cleanup (#5459)
- Migrated query persist from AsyncStorage to mmkv (#5404, #5524)
- Webview refactor (#5499)
- Replaced Segment (#5474)
- Low fee's on first estimate (#5503)
- Upgraded reservoir (#5514)
- Bump reanimated to v3.8.0 (#5517)
- Changed default theme from light to system (#5518)
- Updated logic for wallet connect SignTransactionSheet (#5471)

### Fixed

- Fixed reanimated and RNGH imports (#5480)
- Fixed layout shift for mints carousel card (#5485)
- Fixed android clipboard alerts (#5486)
- Fixed weekly earnings points breakdown (#5469)
- Fixed tappable area on wallet name (#5496)
- Fixed null deconstruction for wallet connect (#5493)
- Fixed dark mode theme which impacted ENS confirmation screen (#5502)
- Fixed initiating render on NFT offers (#5501)

## [1.9.18] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.18)

### Added

- Added ability to report NFT as spam to simplehash (#5434)
- Added fallback icons for contract interactions where we may not have nft images (#5456)
- Added support for Avalanche (#5430)
- Added support for Blast (#5463)

### Changed

- Removed native advanced settings as dev settings is newly preferred (#5416)
- App icon refactor (#5444)
- null safety placed on input filed focus (#5446)
- Points referrals card refactor (#5367)
- Removed duplicate rows in sign transaction sheet (#5451)
- Upgrade reanimated (#5200)
- Bumped dependencies for Wallet Connect (#5400)
- Disabled and removed Flipper (#5464)
- Removed rn-worklet-core package (#5465)

### Fixed

- Fixed rainbow animation on home screen (#5440)
- Fixed crash when tapping network info button on L2 sends (#5429)
- Fixed identify calls for analytics (#5442)
- Polished pending transaction details UI (#5441)
- Fixed ability to save NFT as an image on device (#5447)
- Increased number of pixel difference needed to qualify as non-gesture mode navigation (#5460)
- Fixed approval number formatting (#5457)
- Fixed mint pending label (#5455)
- Fixed a null response that was impacting dapps using viem/wagmi (#5454)

## [1.9.17] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.17)

### Added

- added transferTo field in send details (#5384)
- added accent colors to NFTs (#5412)
- added translations for points, notification strings and new wallet connect strings (#5412)
- added sell button to the NFT expanded state if an offer exists (#5428)

### Changed

- removed unused dependencies and updated some (#5417, #5427)
- transactions refactor (#5369)
- coin icon refactor (#5418)

### Fixed

- reduced imgix usage to fix NFT issues (#5413)

## [1.9.16] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.16)

### Added

- Added zustand and core pendingTx state (#5383)

### Changed

- Bump prettier from 2.2.1 to 3.2.5 (#5386)
- updated transaction queries (#5385)
- migrated nonce management to zustand (#5395)
- took portfolio off of websocket (#5371)
- migrate pinned and hidden tokens (#5410)

### Fixed

- bumped eth-sig-util to fix signing issues (#5376)
- fixed wallet connect issue with incompatible namespaces (#5387)
- fixed white screen on Zora mints (#5411)

## [1.9.15] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.15)

### Added

- Added ability to get price impact on swap (#5335, #5351, #5354, #5356)
- Points tweaks for better error handling (#5341, #5362)
- Added native value to currency rows (#5374)
- Added rainbow smol NFT address to unlock icon (#5381)

### Changed

- SVG sanitization (#5342)
- Removed savings code (#5344)
- Removed swaps generic assets references (#5345)
- useAsset hooks clean up (#5350)
- Removed all logic for DPI (#5343)
- Removed networks from assetType (#5364)
- Migrated charts to Addys REST API (#5370)
- Migrated asset prices to Addys REST API (#5357)
- Disabled frame processor for vision camera to fix Android builds (#5379)

### Fixed

- Fixed an issue where non compatible asset types were being sent on the new balances endpoint (#5349)
- Fixed an issue where the block explorer link was incorrect on an l2 transaction (#5333)
- Fixed e2e flakiness (#5346)
- Fixed zero eth check (#5361)
- Fixed profiles deeplinks (#5365)
- Fixed marketing route props for points push notification (#5366)
- Fixed centralization to arc client selection (#5368)
- Fixed an overflowing context menu on Android NFT expanded view (#5339)
- Fixed remote card on points tab not appearing (#5372)
- Fixed a bug where Tuesday’s would show same day on week end (#5338)
- Fixed camera component (#5355)
- Fixed issue where networks weren’t updated properly for selected assets (#5389)
- Fixed a WC issue where if on a different wallet then connected one then a formatting issue would occur (#5390)
- Fixed extra spacing on coin row icons (#5391)
- Fixed an icon not working on points remote card on Android devices (#5392)
- Added data for curated tokens (#5396)
- Fixed selecting max bug on native swaps (#5399)

## [1.9.14] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.14)

### Added

- Included new contract address to unlock Smol icon (#5311)
- Backend driven cards (#5198)
- Points notifications toggle opt-out (#5329)

### Changed

- Upgraded camera package (#5178)
- Bumped fastlane (#5331)

### Fixed

- Bumped react-native-linear-gradient (#5328)
- Fixes to rank cards in points tab (#5332)

## [1.9.13] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.13)

### Added

- More translations for newer features (#5292)

### Changed

- Remove testnet option from developer settings (#5308)
- Update what logs get sent to sentry (#5309)

## [1.9.12] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.12)

### Added

- Added the ability to paste full link into ref code input (#5252)
- Added debug logs for cross-chain bug discovery (#5246)
- Added sorting to NFTs (#5270)
- Added support for handling unknown error types (#5279)

### Changed

- Prevent input autofocus if referral code is already validated (#5244)
- remove rainbow emojis from tweet intent (#5249)
- Hide referral section on watched wallets (#5250)
- Rank card formatting tweaks (#5259)
- Updated next drop formatting to include minutes and day (#5263)
- Remote Promo Sheets ability to check for points (#5261)
- Updated rank card to accommodate for large num (#5265)
- Updated formatting on rank and tweet intent total points (#5251)
- Changes to the swap entry point to be the main swap screen instead of the currency select modal (#5247)
- Refactor points sign in (#5268)
- Cleaned up NFT sorting (#5289)
- Changed UI for unranked users (#5293)
- Remote config overhaul (#5297)

### Fixed

- Fixed total points not updating when switching wallets on Android (#5243)
- Fixed an onboarding error to points with sign in (#5257)
- Fixed max width on ENS name for leaderboard formatting issue (#5258)
- Fixed logic to refetch points after next drop and onboarding (#5260)
- Fixed .toLowercase() on undefined (#5267)
- Fixed displaying WalletConnect v2 list items that don't have an icon (#5266)
- Fixed newline encoding on Android (#5280)
- Fixed bug that makes it possible for read-only wallets to enter onboarding flow after deeplinking in from a referral link (#5281)
- Fixed NFT sort by floor price (#5284)
- Fixed no trade routes appearing on swaps (#5287) (#5295)

## [1.9.11] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.11)

### Added

- Points v1 (#5174)
- Graphql api key (#5211)
- Ability to implement general marketing notifications (#5206)
- Enabled Zora for transaction simulation (#5226)

### Changed

- Handling of hex transaction types (#5214)
- Updated client to use new token search aggregator across networks (#5190)
- Updated messaging on warnings for transaction simulation (#5224)
- Improved error handling for unknown urls (#5213)
- Allow special characters in featured mint titles (#5239)

### Fixed

- Fixed swap input currencylist value bug (#5221)
- Fixed scroll issue on discover search (#5227)
- Fixed a crash that would intermittently happen when switching wallets (#5232)

## [1.9.10] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.10)

### Added

- Tx Simulation (#5177)
- RPC Proxy updates (#5169)
- Remote promo sheet capabilities (#5140)

### Changed

- ‘An error occurred’ popup changes (#5187)

### Fixed

- Android navigation bar now matches app theme (#5150)
- Infinite render on swaps modal bug (#5191)

## [1.9.9] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.9)

### Added

- Bug fixes
- WC improvements

## [1.9.8] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.8)

### Added

- WC dapp warnings
- e2e updates
- Fee updates to NFT Mints
- Account Asset improvements

## [1.9.7] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.7)

### Added

- points v0
- prompt app reviews
- bug fixes

## [1.9.6] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.6)

### Added

- in app mints
- i18n support
- Rainbow Tabs
- OP Rewards Round 2
- more user pain points fixes

## [1.9.5] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.5)

### Added

- WC improvements
- Gas improvements
- NFT Offers networks support
- Wallet loading state fix
- Other bug fixes & improvements

## [1.9.4] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.4)

### Added

- Mints feature
- detox e2e fixes
- WC version bumps & fixes
- Gas fixes

## [1.9.3] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.3)

### Added

- WC Updates

## [1.9.2] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.2)

### Added

- WC Updates
- Navigation upgrades
- 1559 for L2s
- Adworld app icon
- F2C updates

## [1.9.1] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.1)

### Added

- Turn on gif support
- Fix Base swaps
- Fix cache key

## [1.9.0] (https://github.com/rainbow-me/rainbow/releases/tag/v1.9.0)

### Added

- Added back keyboard area #5000
- Added the ability to accept NFT Offers #4965
- Get NFT expanded state floor price from Reservoir if available #5006

### Changed

- React Native version bump #4955
- Improved image performance #5001

### Removed

- Goerli support #4986

### Fixed

- Updated Base network icon #4992
- ERC-20 charts haptics fix #5004
- Fixed some crashes in appstate #5002
- Fix WC app redirects #5005

## [1.8.28] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.28)

### Added

- Base Support Updates

## [1.8.27] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.27)

### Added

- testnet update

## [1.8.26] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.26)

### Added

- Swaps upgrade
- Poolsuite

## [1.8.25] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.25)

### Added

- Base network support
- NFT offers fixes
- Gas fixes for L2s

## [1.8.24] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.24)

### Added

- Zora Swaps/Bridging
- Defi positions
- Mint: POAPs

## [1.8.23] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.23)

### Added

- NFT offers v1
- bug fixes

## [1.8.22] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.22)

### Added

- Some NFT offers work (behind flag)
- RN upgrade to 0.70.9
- Zorb app icon

## [1.8.21] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.21)

### Added

- WCv2 Updates
- Zora Support

## [1.8.20] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.19)

### Added

- WCv2 updates
- PIN keychain updates (droid)
- Diagnostic Sheet updates

## [1.8.19] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.19)

### Added

- Keychain updates
- Sentry updates
- Output based swaps on Arbitrum
- F2C: added Moonpay & Coinbase
- NFT metadata refresh

## [1.8.18] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.18)

### Added

- Deeplinks fix (WC Connections)
- WC v2 auth handling

## [1.8.17] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.17)

### Added

- Android Backup Improvements
- iPhone 14 Safe area fixes on sheets

## [1.8.16] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.16)

### Added

- Ledger support
- Finiliar NFT app icon
- Ratio fees fix

## [1.8.15] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.15)

### Added

- NFT Refactor
- WC improvements
- Google Account Switching for Backups

## [1.8.14] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.14)

### Added

- Ratio to our f2c flow
- Fixed colors on send sheet
- Wallet connect V2
- Performance improvements

## [1.8.13] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.13)

### Added

- BSC release

### Changed

- Other bug fixes and performance improvements

## [1.8.12] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.12)

### Changed

- F2C Ramp
- OP Improvements
- L2 Transactions
- Pool Together App Icon
- other bug fixes and improvements

## [1.8.11] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.11)

### Changed

- more OP fixes
- performance improvements

## [1.8.10] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.10)

### Added

- OP rewards

### Changed

- OP reward fixes

## [1.8.9] (https://github.com/rainbow-me/rainbow/releases/tag/v1.8.9)

### Changed

- ledger prep items
- OP rewards prep items
- version bumps and other improvements
- bug fix for stale pricing

## [1.8.8] (https://github.com/rainbow-me/rainbow/releases/tag/rc-v1.8.6)

### Changed

- 1.8.7 hotfix
- fix balance updates on L1 sends

## [1.8.7] (https://github.com/rainbow-me/rainbow/releases/tag/rc-v1.8.7)

### Changed

- some bug fixes
- ledger prep items
- double eth fix
- OP rewards prep items

## [1.8.6] (https://github.com/rainbow-me/rainbow/releases/tag/rc-v1.8.6)

### Changed

- new Txn Details flag turned on
- ledger prep work (behind feature flag)
- non customer facing improvements & bug fixes

## [1.8.5](https://github.com/rainbow-me/rainbow/releases/tag/v1.8.5)

### Changed

- Some learn card fixes
- Notification improvments
- Some NFT image fixes
- Some small UI tweaks
- Some Ledger stuff (behind feature flag)
- Some BSC prep stuff (rugged for now)

## [1.8.4](https://github.com/rainbow-me/rainbow/releases/tag/v1.8.4)

### Changed

- fixed camera permissions

## [1.8.3](https://github.com/rainbow-me/rainbow/releases/tag/v1.8.3)

### Changed

- Added Doge app icon
- Fixed duplicate eth balance issues
- Updated photo permissions

## [1.8.2](https://github.com/rainbow-me/rainbow/releases/tag/v1.8.2)

### Changed

- Cross chain swaps
- Update to discover home cards
- Other bug fixes and improvements

## [1.8.1](https://github.com/rainbow-me/rainbow/releases/tag/v1.8.1)

### Changed

- Bug fixes
- Small dev focused items
- No new features or user facing items

## [1.8.0](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.10)

### Added

- New updated Homescreen

### Changed

- Small bug fixes / dev improvements
- Some more cross-chain swaps PRs (still behind a feature flag)
- LooksRare marketplace link
- Audio NFTs bugfix

## [1.7.9](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.9)

### Changed

- Notifications Tweaks
- Bug Fixes

## [1.7.8](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.8)

### Added

- Notifications
- Simplehash being used for Polygon NFTs
- React native safe area context
- First PRs for hardware wallet integration

### Changed

- Gas UI alignments & tweaks
- Other small bug fixes (including initializing stuck state fix)
- Fix Android 13 ripple effect

## [1.7.7](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.7)

### Changed

- Update Polygon allowlist
- Gas fee bug fixes
- Bug fixes in create new wallet modal

## [1.7.6](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.6)

### Changed

- Onboarding bug fixes

## [1.7.5](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.5)

### Changed

- Onboarding bug fixes

## [1.7.4](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.4)

### Changed

- Bug fixes

## [1.7.3](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.3)

### Added

- Smolverse custom app icon
- Swaps Promo

### Changed

- Default to "Fast Gas" on swaps for Mainnet/Polygon
- Settings redesign
- Profiles bug fixes
- Android bug fixes
- e2e test improvements

### Removed

- Removed deprecated testnets

## [1.7.2](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.2)

### Changed

- Hide NFTs
- Bug fixes

## [1.7.1](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.1)

### Changed

- Profiles bugfixes

## [1.7.0](https://github.com/rainbow-me/rainbow/releases/tag/v1.7.0)

### Changed

- Profiles release
- Android improvements
- Bug fixes

## [1.6.23](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.23)

### Changed

- Bug fixes
- Performance improvements

## [1.6.22](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.21)

### Changed

- Swap aggregator performance fix

## [1.6.21](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.21)

### Changed

- Swap aggregator gas estimation fix

## [1.6.20](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.20)

### Changed

- Swap aggregator UI fixes - follow up release

## [1.6.19](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.19)

### Added

- Swap aggregator release

### Changed

- Fixes for shitcoin pricing flash
- Fixes for cross-wallet data mixing

## [1.6.18](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.18)

### Added

- Support custom icons
- Support Optimism and Arbitrum collectibles viewing

## [1.6.16](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.16)

### Changed

- Main release
- Bug fixes
- Performance improvements

## [1.6.15](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.15)

### Changed

- Fix for WC dapp contract signature metadata

## [1.6.14](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.14)

### Changed

- Audit deps
- Opensea WC sign message issue
- Send details row crash

## [1.6.13](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.13)

### Changed

- welcome screen adjustments
- fixed queued txs
- pngs for coin icons
- fixed walletconnect disconnect issue
- fixed sending NFTs on android
- fixed android token param for send flow

## [1.6.11](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.11)

### Changed

- separate pending transactions
- i18n wrap up
- update animations
- sentry performance setup

## [1.6.11](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.11)

### Changed

- separate pending transactions
- i18n wrap up
- update animations
- sentry performance setup

## [1.6.10](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.10)

### Added

- Fedora support

### Changed

- Image handling fixes
- Blank charts fix
- Fix disconnecting messages on Android

## [1.6.9](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.9)

### Added

- Codeowners file

### Changed

- Fix zoomable wrapper issues
- Bug fixes and improvements

## [1.6.8](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.8)

- Null Image handling
- Sorted Connected Dapps
- Zoomable Wrapper Fixes
- Assets Address Check

## [1.6.7](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.7)

### Changed

- Fix Testnet Support
- Currency Selection List & Favorites Fixes
- Small Phone tweaks
- Android ENV fixes
- Updated Android Icons

## [1.6.6](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.6)

### Changed

- Uniswap tokens / search to backend
- DPI + trendling list to backend
- design system usage for NFT Expanded State
- ios price widgets
- styled components migration
- deeplinking improvements
- imgix changes

## [1.6.5](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.5)

### Changed

- Fix NFT Family Image Crash

## [1.6.4](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.4)

### Changed

- Fix NFT fetching on failure

## [1.6.3](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.3)

### Changed

- Improved L2 support
- Update deprecated keychain flags
- Asset list improvements (RLV v2)
- More backend proxy updates
- Performance improvements
- Bug fixes

## [1.6.2](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.2)

### Changed

- Fix Add Cash crash

## [1.6.1](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.1)

### Changed

- Fix nonce manager issues
- Fix Arbitrum gas price updates
- Fix POAP filtering
- Fix network switching issues with WC

## [1.6.0](https://github.com/rainbow-me/rainbow/releases/tag/v1.6.0)

### Changed

- Compressed images without quality loss
- Fix send max ETH
- Fix send sheet input focus handling

## [1.5.42](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.42)

### Added

- EIP-1559 support

## [1.5.40](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.40)

### Changed

- Fix Speed up and cancel sheet bug

## [1.5.39](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.39)

### Changed

- Full fix for deeplink send bug

## [1.5.37](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.37)

### Added

- Design System

### Changed

- Fixed Deeplink Send Bug

## [1.5.36](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.36)

### Added

- Nonce Tracking
- Onchain Balance Updates
- Cloudinary SVG improvements

### Changed

- Optimism V2
- Updated Add Cash & Search Analytics
- Fixed Unstoppable Domain Resolution

## [1.5.35](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.35)

### Changed

- RN 66
- NFT V2 Expanded States
- Fix Back Up Sheet Height

## [1.5.34](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.34)

### Changed

- Lowered Exporer Transaction Limit
- Polygon Contract Name handling
- Revert Uniswap fetchng by Volume
- Use StaticJsonRpcProvider

## [1.5.33](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.33)

### Changed

- NFT family name filtering
- Temp disable poaps

## [1.5.31](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.31)

### Added

- Discover Analytics
- Dynamic Token List
- Remote Config
- Poap Support

### Changed

- Fix camera permissions deeplink

## [1.5.30](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.30)

### Changed

- NFT Count analytics

## [1.5.29](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.29)

### Changed

- Separate out L2 explorer init

## [1.5.28](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.28)

### Changed

- Changed source of token list
- ENS & Unstoppable validation fixes

## [1.5.27](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.27)

### Added

- Handle dropped transactions

### Changed

- Switched polygon gas api
- Autoscrolling & RLV jumping fixes

## [1.5.26](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.26)

### Added

- Hide scam tokens
- Support for .com style ENS domains and new Unstoppable TLDs

### Changed

- WC data safety check
- Locked deps
- Reanimated & Camera dimming refactorß
- Search improvements, Fetch by volume
- Savings native token fixes
- Improved NFT family sorting

## [1.5.25](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.25)

### Changed

- Improved App Error Boundary Reporting

## [1.5.24](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.24)

### Added

- App Error Boundary

### Changed

- Send Full WC Errors

## [1.5.23](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.23)

### Added

- SVG support

### Changed

- Enabled Arbitrum
- WalletConnect improvements
- UniswapAssetsInWallet improvements

## [1.5.22](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.22)

### Changed

- Discover performance improvements
- Improved debug & transaction analytics

## [1.5.21](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.21)

### Changed

- Added Opensea API key
- Ethers pending transactions

## [1.5.20](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.20)

### Added

- EIP-618 support
- Support for multiple cloud backups
- Search ENS domains in Discover

### Changed

- Walletconnect speed improvements
- SVG bug fixes

## [1.5.19](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.19)

### Added

- Add QR support for wc links

### Changed

- Fix WalletConnect timeout
- Fix edge cases in send sheet - ENS suggestions
- Remove unnecesary LP calls

## [1.5.18](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.18)

### Added

- Enabled Layer 2 Support: Optimism & Polygon
- Send Sheet - ENS Suggestions

### Changed

- WalletConnect account + network selection
- WalletConnect timeout
- Avatars for contacts
- Default gas limit changes

## [1.5.17](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.17)

### Added

- Merged & Disabled Layer 2 support

### Changed

- WalletConnect improvements
- Fix rerenders on Wallet Screen
- Fix Token Icons & Color

## [1.5.16](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.16)

### Added

- NFT image loading
- NFT Share button

### Changed

- Send Sheet V2
- QR Scanner navigation fix
- Scrollable Settings Modal
- Fixed Uniswap pools network calls
- Rainbow Token Icon URL

## [1.5.15](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.15)

### Changed

- Updated Profile Emoji's & Colors
- Improved Contact ENS Support
- Fixed NFT Share Menu

## [1.5.14](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.14)

### Changed

- Fixed Uniswap v3 NFT related crash

## [1.5.13](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.13)

### Added

- SVG NFT Support
- Share NFTs via Rainbow.me

### Changed

- Fixed Info Button on Swap Input
- Improved ENS Cards
- Android Discover Sheet Fixes
- Android Search Fixes

## [1.5.12](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.12)

### Added

- Nerf Tooltips & Alerts
- NFT Markdown Support
- Custom ENS Assets
- Exchange Token Info Menu

### Changed

- Move Fetching of Uniswap subgraph
- Mo's Bottom Sheets
- Swap Focus Fixes
- Improved Wallet Diagnostics Sheet

## [1.5.11](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.11)

### Changed

- Improved Swap Analytics
- WC signing fix

## [1.5.10](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.10)

### Added

- Moves iOS to Hermes

### Changed

- NFT background Fix
- Secret Phrase Change
- Wallet Switcher on Wallet Screen
- Removed background execution
- Add Cash Warning for Read-Only
- Offline token metadata

## [1.5.9](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.9)

### Added

- Bumped React Native 0.64

### Changed

- Settings Modal Height
- Sharing URL Adjustments

## [1.5.8](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.8)

### Added

- Rainbow Web Profiles
- Swap / Deposit / Withdraw Analytics

### Changed

- Fixed Speeding Up ERC20 Send
- OpenSea Adjustments
- Gas Fixes

## [1.5.7](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.7)

### Added

- Increased Analytics Tracking

### Changed

- Patched WalletConnect
- Bumped Token List

## [1.5.6](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.6)

### Added

- Added Accounts to Send Sheet

### Changed

- Expanded Asset Improvements
- Improved Add Cash Error Messaging
- Increased Search Debounce

## [1.5.5](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.5)

### Changed

- Updated Transaction Error Logging
- Removed Slow Speed from Swap

## [1.5.4](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.4)

### Added

- Token Price Fallback via The Graph
- Gas Estimation Logging

### Changed

- Top Movers Animation tweaked

## [1.5.3](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.4)

### Added

- Extra Details for LP Positions
- Extra Token Details

### Changed

- Numerous Performance Improvements

## [1.5.2](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.2)

### Added

- Support for new WC bridges

### Changed

- Fixes in apps connected button

## [1.5.1](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.1)

### Changed

- Typescript Transaction Parser
- Bug Fixes

## [1.5.0](https://github.com/rainbow-me/rainbow/releases/tag/v1.5.0)

### Added

- Discover Page

### Changed

- RecyclerView Refactor
- Performance Improvements

## [1.2.58](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.58)

### Changed

- Multimedia NFT Image Fallback
- Reanimated Fix
- UI Tweaks

## [1.2.57](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.57)

### Added

- Multimedia NFT support

### Changed

- Fix Lingering Pools
- Bug Fixes

## [1.2.55](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.55)

### Added

- Swap Details Sheet
- Flip button

### Changed

- Fix Testnets
- Bug Fixes

## [1.2.54](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.54)

### Changed

- Bug Fixes

## [1.2.53](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.53)

### Changed

- Improved Search Performance
- Bug Fixes

## [1.2.52](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.52)

### Changed

- Improved Gas Estimation
- Added Rainbow Curated List to Search Results
- Default Slippage for Uniswap

## [1.2.51](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.51)

### Added

- System support for Dark Mode
- Unstoppable Domains Support

## [1.2.50](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.50)

### Added

- Dark Mode Support for iOS 12

## [1.2.49](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.49)

### Added

- Dark Mode
- High Quality NFT Images

### Changed

- Improved Gas Estimation
- Wallet Deletion Fixes
- Avatar Fixes

## [1.2.48](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.48)

### Changed

- UI Bug Fixes

## [1.2.47](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.47)

### Changed

- Search Improvements
- WalletConnect Error Reporting

## [1.2.46](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.46)

### Changed

- Token Approval Improvements

## [1.2.45](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.45)

### Changed

- WC nonce fix

## [1.2.44](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.44)

### Changed

- Improve nonce tracking
- Fix Wallet Connect modals for 0 ETH wallets

## [1.2.43](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.43)

### Added

- Speed up & cancel transactions
- Add WBTC to default favorites

### Changed

- Fix 0 ETH scenarios

## [1.2.42](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.42)

### Added

- Alert for unverified tokens

### Changed

- Swap and approval gas estimation improvements
- Fix for invisible charts issue

## [1.2.41](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.41)

### Added

- Android support merged

### Changed

- Fix for savings
- Android UI fixes

## [1.2.40](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.40)

### Added

- Uniswap LP token charts
- Enable searching by token contract addresses in swap

### Changed

- Fix cloud backup issues
- Fix avatar issues
- Fix small balances/pinning issues
- Fix limited transaction history

## [1.2.39](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.39)

### Added

- Surface Uniswap V2 LP tokens
- Add swap search spinner

## [1.2.38](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.38)

### Added

- Uniswap V2 support

### Changed

- Fix custom gas issues

## [1.2.36](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.36)

### Added

- Handle interrupted wallet creation
- Fallback data provider
- Top Movers

### Changed

- Update Wyre order minimums and limits

## [1.2.35](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.35)

### Added

- Custom gas
- iCloud Backup

## [1.2.34](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.34)

### Changed

- Improvements to charts
- Improvements to animations

## [1.2.33](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.33)

### Changed

- Improvements to charts

## [1.2.30](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.30)

### Added

- Ganache support

## [1.2.29](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.29)

### Changed

- Fix WalletConnect gas problems
- Crash fixes

## [1.2.28](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.28)

### Changed

- Check on chain balance while selecting asset in send flow

## [1.2.27](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.27)

### Added

- Migration v5

## [1.2.26](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.26)

### Added

- Migration v4

### Changed

- check if hasKey instead of loading it directly
- Sort experimental keys in Dev Section

## [1.2.25](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.25)

### Changed

- Support Wyre order reservations
- Add migration v3

## [1.2.24](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.24)

### Added

- Keychain integrity checks
- Prevent add funds actions when keychain integrity checks fail
- Zerion charts integration

### Changed

- Fix deposit/withdraw modal corners
- Restore missing icon in send gas button
- Fix savings deposits
- Fix qrcode scanner behavior

## [1.2.23](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.23)

### Added

- Add welcome screen
- Add icon on splash screen animated hiding
- Add tx default data value
- Add experimental menu and refactor settings
- Instagram QR
- Add COMP
- New QR Codes
- Add ENJ, PAXG, PLR
- Add aliases for styles, routes and logger
- New ChartExpandedState+LiquidityPoolExpandedState theme
- Enable animated splash screen
- Add portal API and migrate existing LoadingOverlay
- Add logic for handling reimports of hidden wallets
- Add RARI metadata
- Add spinner on import button
- Add app settings with ability to wipe keychain
- Add more tracking to swap flow
- Add modifiers to touchX variable in charts
- Add TestFlight check

### Changed

- Migrate to React Navigation 5
- Optimize savings animation
- Make import screen work on Android
- Simplify usage of opacity toggler and make it not animated
- Fix Holo token symbol (HOLO -> HOT)
- Update lockfile
- Update PNK color
- Restore keyboard handling in cool-modals
- Fixes for push notification FCM token retrieval
- Fix share button label alignment
- Force setting correct opacity after togglign focus
- Move cool modals inside rainbow repo
- Fix navigation that breaks for routes that have different names
- Fixes for savings label
- Fix animation for change wlalet and add empty state on android
- Resolve promise for when a user has push notif permissions
- Uncomment copy seeds
- Enable native debugging in Xcode
- Fix displaying alerts in Portal.m
- Remove console.log
- Fix memory leak in Cool Modals
- Move hiding of portal to effect's cleanup
- Fix crash on pull down to refresh
- UI fixes
- Fix RAI-730 with moving removeController to later callback
- Fix crash while opening non-native import sheet
- dont crash when imageUrl is nil
- Move WC sessions to global localstorage
- Fix updating txn title after pending txn watcher completes
- Fetch Uniswap exchange address from global list
- Subscribe listeners on creation and not on every connection
- Fix initial keyboard focusing
- Insufficient Gas → Insufficient ETH
- Mark saving's updated with animated colors
- Probably fix NSInternalInconsistencyException crash
- FlatList to extract unique key based on wallet id and account id
- Some small steps to fix 🤖
- Change AssetSheetHeight to lower to get rid of non-clickable space in…
- Show price per Uniswap LP share, clean up new expanded state styles
- Fix swap search input autodeleting as user types
- Check for ENS name on import of a seed phrase
- Update exchange input when onChangeText function changes
- Improve transaction context menu
- Fix copy address in profile masthead on test networks
- Disable no-array-index-key eslint rule
- Make clocks not running while not needed
- Replace new Date().getTime() by Date.now()
- UI bug fixes, improvements
- Show codepush version under settings
- Fix CoinIconFallback text styles
- Use transparent status bar on 🤖
- Fix status bar on splash screen on Android
- Update redash
- Enforce alphabetization in components
- Patch RN to use continuous corners when possible
- Fix status bar managing in Swap
- Throttle the block listener for reserve updates
- Decrement usage of compound and uniswap graph
- Revert "Reduce number of calls to the graph
- cleanup/improve cool-modals?
- Revert "Remove overdrag from Android
- Upgrade Firebase
- Fix single row height in wallet screen when on testnet
- Minor fixes for Android
- Don't use underlyingPrice to calculate eth savings price
- Port swap and savings to cool-modals
- Revert "Port swap and savings to cool-modals
- Rewrite charts to use d3
- Fix input focusing issues
- Fix displaying deposit modal
- Disable horizontal orientation on Android
- Fix All/Less position on Android
- Set overScrollMode to never
- Fix one-off delay on send sheet inputs
- Fix broken 🌟️ favoriting in Swap flow
- Chart improvements
- Bump lodash from 4.17.15 to 4.17.19
- fix Send flow bugs
- Fix initial flash happening on Swap output's coin icon placeholder
- Fix logger import
- Fix crash when pressing gas speed button
- Log and restore if possible while showing secret

### Removed

- Disable safari debugging
- Get rid of using PanGestureHandler for blocking Swiping
- Remove unncessesary firebase registration
- Remove no longer valid Settings modal tracking in Analytics
- Remove unncessary ImportSeedPhraseSheetWithData
- Remove rebase artifacts
- Remove usage of react-native-animated-number in SavingsListRowAnimate…
- Reduce number of calls to the graph
- Remove overdrag from Android
- Remove not existing savings from Kovan testnet

## [1.2.22](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.22)

### Added

- Add collapse shitcoins in send asset list

### Changed

- Refactor WC connection handling
- Fix check button alignment and blinking
- Always use same random color for FallbackCoinIcon based on token symbol
- Bump react-native-firebase
- Fix TransactionConfirmationScreen title alignment

## [1.2.19](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.19)

### Changed

- Fix uniswap subgraph
- UI Cleanup

## [1.2.18](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.18)

### Added

- Wallets check for brand new wallets and add logging to Sentry

### Changed

- Adjust WalletConnectRedirectSheet styles

## [1.2.17](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.17)

### Added

- Add UMA token info
- Add mobile deeplinking support for domain to rnbwapp.com

### Changed

- Fix bg color in profile header btn
- Fix minor SlackSheet details for notchless phones
- Fix broken list headers in CurrencySelectionList
- WC fixes for mobile deeplinking
- Fix migrations run out of order
- Apply refund and reorder logic to all trade types regardless of protocol
- Handle WC rejections properly
- Fix tx indexes on native activity list

## [1.2.15](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.15)

### Added

- Multi-wallet support
- WalletConnect deeplinking support

### Changed

- WalletConnect upgrade and fixes
- Paging for OpenSea requests to fetch more NFTs

## [1.2.12](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.12)

### Changed

- Updated default gas limit for swaps
- Fixed swap modal crash on unlocks

## [1.2.11](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.11)

### Changed

- Update navigation structure
- Improve Wyre error tracking
- More hookified components and fixes for wallet empty state behavior

## [1.2.10](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.10)

### Added

- Turn on native activity list

## [1.2.9](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.9)

### Added

- Token blacklist
- Trophy case

## [1.2.4-5](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.4-5)

### Changed

- Fix navigation isFocused issues causing different parts of the app to break

## [1.2.4-1](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.4-1)

### Changed

- Bugfixes for broken button animation
- Performance improvements for network calls
- Improved support for Sentry sourcemaps

## [1.2.3-1](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.3-1)

### Changed

- Better biometric support
- Fix import wallet showing old wallet balances

## [1.2.2-4](https://github.com/rainbow-me/rainbow/releases/tag/v1.2.2-4)

### Added

- Uniswap support
- Add to contacts
- Support for deep linking
- Support for Sentry

### Changed

- Upgraded Firebase

## [1.1.5-2](https://github.com/rainbow-me/rainbow/releases/tag/v1.1.5-2)

### Changed

- Bugfix for transaction history with null symbol

## [1.1.5-2](https://github.com/rainbow-me/rainbow/releases/tag/v1.1.5-2)

### Changed

- Bugfix for transaction history with null symbol

## [1.1.4-1](https://github.com/rainbow-me/rainbow/releases/tag/v1.1.4-1)

### Added

- Support for importing private key and seed key
- Collectibles grouped by families
- Uniswap liquidity tokens

### Changed

- WalletConnect support for RPC methods

## [1.1.0-3](https://github.com/rainbow-me/rainbow/releases/tag/v1.1.0-3)

### Added

- New data provider

### Removed

- Removed rainbow-common dependency

## [1.0.0-11](https://github.com/rainbow-me/rainbow/releases/tag/v1.0.0-11)

### Added

- Analytics
- Support for universal and deep linking for Safari mobile web browser

### Changed

- Updated coin icons
- Bugfixes for older phones
- Fix for white screen flash on launch
- Support for larger NFT sizes

## [0.4.0-15](https://github.com/rainbow-me/rainbow/releases/tag/v0.4.0-15)

### Added

- Support for sending NFTs
- Support for sending to ENS addresses
- Autorefresh for unique tokens

### Changed

- Upgrade to WalletConnect v1
- Fix for app crashing when low ETH after having a previous wallet with enough ETH
- Fix for push notification not showing up when app completely closed
- Updated paging logic for transaction history
- Remove dropped/replaced transactions from pending state
- Fix crash that occurs when touching blank activity list below profile masthead while transactions still loading

### Removed

## [0.4.0-1](https://github.com/rainbow-me/rainbow/releases/tag/v0.4.0-1)

### Added

- 🌈
- 👍 feedback when a user copies address

### Changed

- Performance improvements to Activity List
- Improvements for send feedback
- Fixes for iPhone 6 users stuck in a loop with gas sheet when trying to send

### Removed

- Matomo

## [0.3.0-25](https://github.com/rainbow-me/rainbow/releases/tag/v0.3.0-25)

### Added

- WBTC pricing to rely on BTC price feed
- Proper implementation of box shadows

### Changed

- Improved Activity List interactions
- Fix for wrap-around behavior on Activity List
- Better handling for non-token-transfer and non-ETH smart contract interactions
- Fix for multiple push notifications permissions requests on initial WalletConnect connection

## [0.3.0-23](https://github.com/rainbow-me/rainbow/releases/tag/v0.3.0-23)

### Changed

- Fix for app crashing on fresh install for iPhone 6/7
- Fix for issue with multiple touch points causing weird behavior in expanded state
- Fix for blank transactions history while fetching transactions
- Fix for lengthy asset names on Send and Activity

## [0.3.0-22](https://github.com/rainbow-me/rainbow/releases/tag/v0.3.0-22)

### Added

- WalletConnect explainer
- Support for multiple builds

### Changed

- Fixes for navigation bugs
- Fix for delayed Importing notification after importing seed phrase
- Fix for showing seed phrase UI on older iPhones
- Update QR code scanner design

## [0.3.0-4](https://github.com/rainbow-me/rainbow/releases/tag/v0.3.0-4)

### Added

- Import seed phrase

### Changed

- Performance improvements
- Splash screen to be removed after successfully loaded wallet data
- Support for separate reducer changes for settings, assets, transactions, prices
- Support for promisified account refresh

## [0.3.0-3](https://github.com/rainbow-me/rainbow/releases/tag/v0.3.0-3)

### Changed

- Fix for toggle seed phrase button
- Fix for send native currency formatting

## [0.3.0-1](https://github.com/rainbow-me/rainbow/releases/tag/v0.3.0-1)

### Added

- Native currency selection in Settings
- Language selection in Settings (English and French only)
- Support for signing typed data messages
- Expanded details for transactions
- Simple UI for seed phrase backup

### Changed

- Profile screen layout
- Navigation fixes for WalletConnect notifications
- More consistent button behavior when confirming transactions
- Fixed haptic behavior when scanning QR code multiple times

## [0.2.1-3](https://github.com/rainbow-me/rainbow/releases/tag/v0.2.1-3)

### Added

- NFT attributes page
- Offline status indicator
- Support for message signing via WalletConnect
- Piwik support
- Storing 'hide assets' selection
- Grouping WalletConnect sessions view by dapp name
- Clearing out notifications once app opened

### Changed

- Fixed network spinner issue for older iPhones
- Fixed Add Funds flashing at app loading
- Better camera handling for overall app performance
- Navigation fixes
