import {
  type AddressOrEth,
  type ExtendedAnimatedAssetWithColors,
  type ParsedSearchAsset,
  type SupportedAssetAddress,
} from '@/__swaps__/types/assets';
import { type SwapAssetType } from '@/__swaps__/types/swap';
import { type CardType } from '@/components/cards/GenericCard';
import { type LearnCategory } from '@/components/cards/utils/types';
import { type FiatProviderName } from '@/entities/f2c';
import { type UnlockableAppIconKey } from '@/features/app-icon/models/appIcons';
import { type CashSignInTrigger } from '@/features/cash/services/cashSignInService';
import { type OrderFailureReason, type RampNetwork } from '@/features/cash/services/rampOrder';
import { type CashAuthIntent } from '@/features/cash/stores/cashAuthGateStore';
import { type TelemetryErrorReason } from '@/features/cash/utils/getTelemetryErrorReason';
import { type CandleResolution, type ChartType } from '@/features/charts/types';
import { type FavoritedSite } from '@/features/dapp-browser/stores/favoriteDappsStore';
import { type RequestSource } from '@/features/dapp-request/types';
import { type ENSRapActionType } from '@/features/ens/raps/common';
import { type ChainId, type Network } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type PerpPositionSide, type TriggerOrderType } from '@/features/perps/types';
import { type Destination, type Display, type SectionId, type SurfaceDocument, type SurfaceId } from '@/features/placements/surfaces/types';
import { type Placement, type PlacementItem } from '@/features/placements/types';
import { type PolymarketMarket } from '@/features/polymarket/types/polymarket-event';
import { type SpotPnlSheetEntryPoint, type SpotPnlVariant } from '@/features/spot-pnl/core/spotPnl';
import { type WalletLibraryType } from '@/features/wallet/core/walletLibrary';
import { type EthereumWalletType } from '@/helpers/walletTypes';
import { type PairHardwareWalletNavigatorParams } from '@/navigation/types';
import { type TokenLauncherAnalyticsParams } from '@/screens/token-launcher/state/tokenLauncherStore';
import {
  type DepositFailureMetadata,
  type DepositSuccessMetadata,
  type WithdrawalFailureMetadata,
  type WithdrawalSuccessMetadata,
} from '@/systems/funding/types';
import { type CrosschainQuote, type Quote, type QuoteError } from '@rainbow-me/swaps';

import { type AnyPerformanceLog, type Screen } from '../state/performance/operations';

/**
 * All events, used by `analytics.track()`
 */
export const event = {
  manuallyDisconnectedFromWalletConnectConnection: 'Manually disconnected from WalletConnect connection',
  receivedWcConnection: 'Received wc connection',
  resetAssetSelectionSend: 'Reset Asset Selection Send',
  searchQuery: 'Search Query',
  showSecretView: 'Show Secret View',
  shownWalletconnectSessionRequest: 'Shown Walletconnect session request',
  tappedAddExistingWallet: 'Tapped Add Existing Wallet',
  tappedCreateNewWallet: 'Tapped Create New Wallet',
  tappedDeleteWallet: 'Tapped Delete Wallet',
  tappedEdit: 'Tapped Edit',
  tappedWatchAddress: 'Tapped Watch Address',
  toggledAnNFTAsHidden: 'Toggled an NFT as Hidden',
  viewedEnsProfile: 'Viewed ENS profile',
  viewedProfile: 'Viewed profile',
  applicationBecameInteractive: 'Application became interactive',
  changedLanguage: 'Changed language',
  changedNativeCurrency: 'Changed native currency',
  changedNetwork: 'Changed network',
  changedNativeCurrencyInputSend: 'Changed native currency input in Send flow',
  changedTokenInputSend: 'Changed token input in Send flow',
  sentTransaction: 'Sent transaction',
  setAppIcon: 'Set App Icon',
  tappedDoneEditingWallet: 'Tapped "Done" after editing wallet',
  tappedCancelEditingWallet: 'Tapped "Cancel" after editing wallet',
  tappedEditWallet: 'Tapped "Edit Wallet"',
  tappedNotificationSettings: 'Tapped "Notification Settings"',
  tappedDeleteWalletConfirm: 'Tapped "Delete Wallet" (final confirm)',
  errorUpdatingBackupStatus: 'Error updating Backup status',
  errorDuringICloudBackup: `Error during iCloud Backup`,
  errorDuringGoogleDriveBackup: `Error during Google Drive Backup`,
  ignoreHowToEnableICloud: 'Ignore how to enable iCloud',
  viewHowToEnableICloud: 'View how to Enable iCloud',
  iCloudNotEnabled: 'iCloud not enabled',
  importedSeedPhrase: 'Imported seed phrase',
  showWalletProfileModalForImportedWallet: 'Show wallet profile modal for imported wallet',
  showWalletProfileModalForReadOnlyWallet: 'Show wallet profile modal for read only wallet',
  showWalletProfileModalForUnstoppableAddress: 'Show wallet profile modal for Unstoppable address',
  showWalletProfileModalForENSAddress: 'Show wallet profile modal for ENS address',
  tappedImportButton: 'Tapped "Import" button',
  startedExecutingJavaScriptBundle: 'Started executing JavaScript bundle',
  firstAppOpen: 'First App Open',
  applicationDidMount: 'React component tree finished initial mounting',
  pressedButton: 'Pressed Button',
  appStateChange: 'State change',
  analyticsTrackingDisabled: 'analytics_tracking.disabled',
  analyticsTrackingEnabled: 'analytics_tracking.enabled',
  debugIdentifyProbe: 'debug.identify_probe',
  swapSubmitted: 'Submitted Swap',
  cardPressed: 'card.pressed',
  learnArticleOpened: 'learn_article.opened',
  learnArticleShared: 'learn_article.shared',
  qrCodeViewed: 'qr_code.viewed',
  buyButtonPressed: 'buy_button.pressed',
  addWalletFlowStarted: 'add_wallet_flow.started',
  sendMaxPressed: 'Clicked "Max" in Send flow input',

  notificationPermissionRequested: 'notification_permission.requested',
  notificationPermissionGranted: 'notification_permission.granted',
  notificationPermissionDenied: 'notification_permission.denied',
  notificationPermissionSkipped: 'notification_permission.skipped',

  notificationsPromoNotificationSettingsChanged: 'Changed Global Notification Settings',
  notificationsPromoTapped: 'Tapped Push Notification',

  /**
   * Called either on click or during an open event callback. We want this as
   * early in the flow as possible.
   */
  f2cProviderFlowStarted: 'f2c.provider.flow_opened',
  /**
   * Called when the provider flow is completed and the user can close the
   * modal. This event DOES NOT mean we have transaction data.
   */
  f2cProviderFlowCompleted: 'f2c.provider.flow_completed',
  /**
   * Called if a provider flow throws an error.
   */
  f2cProviderFlowErrored: 'f2c.provider.flow_errored',
  /**
   * Called when we have transaction data. This is fired a while after a
   * provider flow completes because we need to wait for the transaction to hit
   * the blockchain.
   */
  f2cTransactionReceived: 'f2c.transaction_received',
  pairHwWalletNavEntered: 'pair_hw_wallet_nav.entered',
  pairHwWalletNavExited: 'pair_hw_wallet_nav.exited',
  rewardsViewedSheet: 'rewards.viewed_sheet',
  cashDepositIntroViewed: 'cash.deposit_intro_viewed',
  cashDepositSignupPausedViewed: 'cash.deposit_signup_paused_viewed',
  cashAmountEntered: 'cash.amount_entered',
  cashBuyOrderSubmitted: 'cash.buy_submitted',
  cashBuyOrderCompleted: 'cash.buy_completed',
  cashBuyOrderFailed: 'cash.buy_failed',
  cashWalletCheckFailed: 'cash.wallet_check_failed',
  cashPhoneSubmitted: 'cash.phone_submitted',
  cashPhoneSubmitFailed: 'cash.phone_submit_failed',
  cashPhoneResendFailed: 'cash.phone_resend_failed',
  cashPhoneAlreadyRegistered: 'cash.phone_already_registered',
  cashExistingAccountRecoverySelected: 'cash.existing_account_recovery_selected',
  cashLostPasskeyRecoverySelected: 'cash.lost_passkey_recovery_selected',
  cashPhoneVerified: 'cash.phone_verified',
  cashPhoneVerifyFailed: 'cash.phone_verify_failed',
  cashKycSubmitted: 'cash.kyc_submitted',
  cashKycApproved: 'cash.kyc_approved',
  cashKycAwaitingDecision: 'cash.kyc_awaiting_decision',
  cashKycFailed: 'cash.kyc_failed',
  cashPasskeySubmitted: 'cash.passkey_submitted',
  cashPasskeyAdded: 'cash.passkey_added',
  cashPasskeyFailed: 'cash.passkey_failed',
  cashCardLinked: 'cash.card_linked',
  cashCardLinkFailed: 'cash.card_link_failed',
  cashWalletLinkPrompted: 'cash.wallet_link_prompted',
  cashWalletLinked: 'cash.wallet_linked',
  cashWalletLinkFailed: 'cash.wallet_link_failed',
  cashSignInSubmitted: 'cash.sign_in_submitted',
  cashSignInSucceeded: 'cash.sign_in_succeeded',
  cashSignInFailed: 'cash.sign_in_failed',
  cashSignInCancelled: 'cash.sign_in_cancelled',
  rewardsPressedPendingEarningsCard: 'rewards.pressed_pending_earnings_card',
  rewardsPressedAvailableCard: 'rewards.pressed_available_card',
  rewardsPressedPositionCard: 'rewards.pressed_position_card',
  rewardsPressedSwappedCard: 'rewards.pressed_swapped_card',
  rewardsPressedBridgedCard: 'rewards.pressed_bridged_card',
  rewardsPressedLeaderboardItem: 'rewards.pressed_leaderboard_item',

  wcNewPairing: 'New WalletConnect pairing',
  wcNewPairingTimeout: 'New WalletConnect pairing time out',
  wcNewSessionTimeout: 'New WalletConnect session time out',
  wcNewSessionRejected: 'Rejected new WalletConnect session',
  wcNewSessionApproved: 'Approved new WalletConnect session',
  wcShowingSigningRequest: 'Showing Walletconnect signing request',

  wcRequestFailed: 'wc.failed_request',

  positionsOpenedSheet: 'Opened position Sheet',
  positionsOpenedExternalDapp: 'Viewed external dapp',
  positionsOpenedAsset: 'Opened asset from position',

  appIconUnlockSheetViewed: 'app_icon_unlock_sheet.viewed',
  appIconUnlockSheetCTAPressed: 'app_icon_unlock_sheet.cta_pressed',

  txRequestShownSheet: 'request.sheet.show',
  txRequestReject: 'request.rejected',
  txRequestApprove: 'request.approved',
  addNewWalletGroupName: 'add_new_wallet_group.name',

  // swaps related analytics
  swapsSelectedAsset: 'swaps.selected_asset',
  swapsSearchedForToken: 'swaps.searched_for_token',
  swapsChangedChainId: 'swaps.changed_chain_id',
  swapsFlippedAssets: 'swaps.flipped_assets',
  swapsToggledDegenMode: 'swaps.toggled_degen_mode',
  swapsReceivedQuote: 'swaps.received_quote',
  swapsSubmitted: 'swaps.submitted',
  swapsFailed: 'swaps.failed',
  swapsSucceeded: 'swaps.succeeded',
  swapsQuoteFailed: 'swaps.quote_failed',
  swapsGasUpdatedPrice: 'Updated Gas Price',
  insufficientNativeAssetForAction: 'insufficient_native_asset_for_action',

  // app browser events
  browserTrendingDappClicked: 'browser.trending_dapp_pressed',
  browserAddFavorite: 'browser.add_favorite',
  browserTapFavorite: 'browser.tap_favorite',

  performanceTimeToSign: 'performance.time_to_sign',
  performanceTimeToSignOperation: 'performance.time_to_sign.operation',

  addFavoriteToken: 'add_favorite_token',
  watchWallet: 'watch_wallet',

  // claimables
  claimClaimableSucceeded: 'claim_claimable.succeeded',
  claimClaimableFailed: 'claim_claimable.failed',
  claimablePanelOpened: 'claimable_panel.opened',

  // error boundary
  errorBoundary: 'error_boundary.viewed',
  errorBoundaryReset: 'error_boundary.reset',

  // token details
  tokenDetailsErc20: 'token_details.erc20',
  tokenDetailsNFT: 'token_details.nft',

  // token lists (wallet, swap, send)
  tokenList: 'token_list',

  // token launcher
  tokenLauncherStepChanged: 'token_launcher.step_changed',
  tokenLauncherTokenCreated: 'token_launcher.token_created',
  tokenLauncherSharePressed: 'token_launcher.share_pressed',
  tokenLauncherAbandoned: 'token_launcher.abandoned',
  tokenLauncherCreationFailed: 'token_launcher.creation_failed',
  tokenLauncherImageUploadFailed: 'token_launcher.image_upload_failed',
  tokenLauncherWalletLoadFailed: 'token_launcher.wallet_load_failed',

  // network status
  networkStatusOffline: 'network_status.offline',
  networkStatusReconnected: 'network_status.reconnected',

  // wallet initialization
  walletCreateSucceeded: 'wallet_create.succeeded',
  walletCreateFailed: 'wallet_create.failed',
  walletInitializationFailed: 'wallet_initialization.failed',

  // performance
  performanceReport: 'performance.report',
  performanceInitializeWallet: 'Performance Wallet Initialize Time',

  // discover screen
  timeSpentOnDiscoverScreen: 'Time spent on the Discover screen',
  discoverCardPressed: 'discover.card_pressed',
  discoverPredictionOrderPressed: 'discover.prediction_order_pressed',
  discoverTabPressed: 'discover.tab_pressed',
  discoverSectionPressed: 'discover.section_pressed',
  discoverCarouselScrolled: 'discover.carousel_scrolled',
  placementInteraction: 'placement.interaction',
  surfaceInteraction: 'surface.interaction',

  // ens
  ensInitiatedRegistration: 'Initiated ENS registration',
  ensEditedRecords: 'Edited ENS records',
  ensCompletedRegistration: 'Completed ENS registration',
  ensExtended: 'Extended ENS',
  ensTransferredControl: 'Transferred ENS control',
  ensSetPrimary: 'Set ENS to primary ',
  ensRapFailed: 'Rap failed',
  ensRapStarted: 'Rap started',
  ensRapCompleted: 'Rap completed',

  // backup
  backupError: 'backup.error',
  backupSavedPassword: 'Saved backup password on iCloud',
  backupSkippedPassword: "Didn't save backup password on iCloud",
  backupComplete: 'Backup Complete',
  backupConfirmed: 'Tapped "Confirm Backup"',
  backupSheetShown: 'BackupSheet shown',
  backupChoosePassword: 'Choose Password Step',

  // QR code
  qrCodeScannedAddress: 'Scanned address QR code',
  qrCodeScannedProfile: 'Scanned Rainbow profile url',
  qrCodeScannedWalletConnect: 'Scanned WalletConnect QR code',
  qrCodeScannedInvalid: 'Scanned broken or unsupported QR code',

  // navigation events
  navigationAddCash: 'Tapped "Add Cash"',
  navigationSwap: 'Tapped "Swap"',
  navigationSend: 'Tapped "Send"',
  navigationMyQrCode: 'Tapped "My QR Code"',

  // Wallet Profile Modal Events
  walletProfileCancelled: 'Tapped "Cancel" on Wallet Profile modal',
  walletProfileSubmitted: 'Tapped "Submit" on Wallet Profile modal',

  // welcome screen
  welcomeNewWallet: 'Tapped "Get a new wallet"',
  welcomeAlreadyHave: 'Tapped "I already have one"',

  // discover screen
  discoverTapSearch: 'Tapped Search',

  // app store review
  appStoreReviewPrompted: 'app_store_review.prompted',

  // refresh account data
  refreshAccountData: 'refresh_account_data',

  // pending transactions
  pendingTransactionResolved: 'pending_transaction.resolved',
  minedTransactionAssetsResolved: 'mined_transaction.assets_resolved',
  minedTransactionAssetsTimedOut: 'mined_transaction.assets_timed_out',

  // charts
  chartTypeChanged: 'Changed Chart Type',
  candleResolutionChanged: 'Changed Candle Resolution',

  // perps
  perpsOpenedPosition: 'perps.opened_position',
  perpsOpenPositionCanceled: 'perps.open_position.canceled',
  perpsOpenPositionFailed: 'perps.open_position.failed',
  perpsClosedPosition: 'perps.closed_position',
  perpsClosePositionFailed: 'perps.close_position.failed',
  perpsTriggerOrderCreated: 'perps.trigger_order_created',
  perpsTriggerOrderFailed: 'perps.trigger_order.failed',
  perpsTriggerOrderCanceled: 'perps.trigger_order_canceled',
  perpsTriggerOrderCancelFailed: 'perps.trigger_order_cancel.failed',
  perpsWithdrew: 'perps.withdrew',
  perpsWithdrawFailed: 'perps.withdraw.failed',
  perpsAddedToPosition: 'perps.added_to_position',
  perpsAddedToPositionFailed: 'perps.added_to_position.failed',
  perpsTradeDetailsSharePressed: 'perps.trade_details.share_pressed',

  // linked markets (a perp's spot token, a token's perp)
  linkedMarketCardPressed: 'linked_market_card.pressed',
  perpUnderlyingAssetPressed: 'perp_underlying_asset.pressed',
  tokenTradePerpPressed: 'token_trade_perp.pressed',

  // spot p&l
  spotPnlSheetViewed: 'spot_pnl.sheet.viewed',
  spotPnlPillShown: 'spot_pnl.pill.shown',

  // top holders
  topHoldersShown: 'top_holders.shown',

  // predictions
  predictionsPlaceOrder: 'predictions.place_order',
  predictionsPlaceOrderFailed: 'predictions.place_order.failed',
  predictionsRedeemPosition: 'predictions.redeem_position',
  predictionsRedeemPositionFailed: 'predictions.redeem_position.failed',
  predictionsDeposit: 'predictions.deposit',
  predictionsDepositFailed: 'predictions.deposit.failed',
  predictionsWithdrawal: 'predictions.withdrawal',
  predictionsWithdrawalFailed: 'predictions.withdrawal.failed',
  predictionsOrderMatchFailed: 'predictions.order_match.failed',

  // rnbw rewards
  rnbwRewardsClaim: 'rnbw_rewards.claim',
  rnbwRewardsClaimFailed: 'rnbw_rewards.claim.failed',

  // rnbw airdrop
  rnbwAirdropClaim: 'rnbw_airdrop.claim',
  rnbwAirdropClaimFailed: 'rnbw_airdrop.claim.failed',

  // rnbw staking
  rnbwStakingStake: 'rnbw_staking.stake',
  rnbwStakingStakeFailed: 'rnbw_staking.stake.failed',
  rnbwStakingUnstake: 'rnbw_staking.unstake',
  rnbwStakingUnstakeFailed: 'rnbw_staking.unstake.failed',
} as const;

type SwapEventParameters<T extends 'swap' | 'crosschainSwap'> = {
  type: T;
  isBridge: boolean;
  inputAssetSymbol: string;
  inputAssetName: string;
  inputAssetAddress: AddressOrEth | string;
  inputAssetChainId: ChainId;
  inputAssetType: string;
  inputAssetAmount: number;
  outputAssetSymbol: string;
  outputAssetName: string;
  outputAssetAddress: AddressOrEth | string;
  outputAssetChainId: ChainId;
  outputAssetType: string;
  outputAssetAmount: number;
  mainnetAddress: string | undefined;
  tradeAmountUSD: number;
  degenMode: boolean;
  isSwappingToPopularAsset: boolean;
  isHardwareWallet: boolean;
};

type SwapsEventFailedParameters<T extends 'swap' | 'crosschainSwap'> = {
  errorMessage: string | null;
} & SwapEventParameters<T>;

type SwapsEventSucceededParameters<T extends 'swap' | 'crosschainSwap'> = {
  nonce: number | undefined;
} & SwapEventParameters<T>;

type WalletCreateEventParams = {
  isImported: boolean;
  isRestoring: boolean;
  isReadOnly: boolean;
  isHardwareWallet: boolean;
  isHDWallet: boolean;
  ethereumWalletType: EthereumWalletType;
  walletLibraryType: WalletLibraryType;
  silent: boolean;
  overwrite: boolean;
  hasCheckedWallet: boolean;
};

/**
 * Properties corresponding to each event
 */
export type EventProperties = {
  [event.sendMaxPressed]: undefined;
  [event.firstAppOpen]: undefined;
  [event.applicationDidMount]: undefined;
  [event.appStateChange]: {
    category: 'app state';
    label: string;
  };
  [event.pressedButton]: {
    buttonName: string;
    action: string;
  };
  [event.analyticsTrackingDisabled]: undefined;
  [event.analyticsTrackingEnabled]: undefined;
  [event.debugIdentifyProbe]: {
    probe: 'installSource' | 'currency';
    value: string;
  };
  [event.swapSubmitted]: {
    usdValue: number;
    inputCurrencySymbol: string;
    outputCurrencySymbol: string;
  };
  [event.notificationPermissionRequested]: undefined;
  [event.notificationPermissionGranted]: undefined;
  [event.notificationPermissionDenied]: undefined;
  [event.notificationPermissionSkipped]: undefined;
  [event.notificationsPromoNotificationSettingsChanged]: {
    topic: string;
    action: string;
  };
  [event.notificationsPromoTapped]: {
    campaign: string;
  };
  [event.cardPressed]: {
    cardName: string;
    routeName: string;
    cardType: CardType;
  };
  [event.learnArticleOpened]: {
    durationSeconds: number;
    url: string;
    cardId: string;
    category: LearnCategory;
    displayType: CardType;
    routeName: string;
  };
  [event.learnArticleShared]: {
    url: string;
    category: string;
    cardId: string;
    durationSeconds: number;
  };
  [event.qrCodeViewed]: {
    component: string;
  };
  [event.buyButtonPressed]: {
    amount?: number;
    componentName: string;
    newWallet?: boolean;
    routeName: string;
  };
  [event.addWalletFlowStarted]: {
    isFirstWallet: boolean;
    type: 'backup' | 'seed' | 'watch' | 'ledger_nano_x' | 'new';
  };
  [event.f2cProviderFlowStarted]: {
    /**
     * Name of the provider that was selected
     */
    provider: FiatProviderName;
    /**
     * Locally-generated string ID used to associate start/complete events.
     */
    sessionId?: string;
  };
  [event.f2cProviderFlowCompleted]: {
    /**
     * Name of the provider that was selected. This should be saved along with
     * the pending transaction.
     */
    provider: FiatProviderName;
    /**
     * Locally-generated string ID used to associate start/complete events.
     * This should be saved along with the pending transaction so that when we
     * get transaction data we can emit an event with this sessionId.
     */
    sessionId?: string;
    /**
     * Whether or not we were able to determine if the onramp was successful. A
     * `true` value indicates YES, and `undefined` or `false` indicates NO, or
     * that this provider doesn't give us enough info to determine this.
     */
    success?: boolean;
    /**
     * The following properties are only available on some providers e.g. Ratio
     */
    fiat_amount?: string;
    fiat_currency?: string;
    fiat_source?: 'bank' | 'card';
    crypto_network?: string;
    crypto_amount?: string;
    crypto_price?: string;
    crypto_currency?: string;
    crypto_fee?: string;
  };
  [event.f2cProviderFlowErrored]: {
    /**
     * Name of the provider that was selected
     */
    provider: FiatProviderName;
    /**
     * Locally-generated string ID used to associate start/complete events.
     */
    sessionId?: string;
  };
  [event.f2cTransactionReceived]: {
    /**
     * Name of the provider that was selected
     */
    provider: FiatProviderName;
    /**
     * Locally-generated string ID used to associate start/complete events.
     * This should have been saved along with the pending transaction so that
     * when we get transaction data we can emit an event with this sessionId.
     */
    sessionId?: string;
  };
  [event.pairHwWalletNavEntered]: PairHardwareWalletNavigatorParams;
  [event.pairHwWalletNavExited]: PairHardwareWalletNavigatorParams & {
    step: string;
  };
  [event.rewardsViewedSheet]: undefined;
  [event.cashDepositIntroViewed]: undefined;
  [event.cashDepositSignupPausedViewed]: undefined;
  [event.cashAmountEntered]: {
    /** The USD amount confirmed with the Add with Apple Pay button. */
    amount: number | undefined;
    /** The amount-entry surface at confirmation. */
    entryMode: 'keypad';
  };
  [event.cashBuyOrderSubmitted]: {
    /** The submitted USD amount. */
    amount: number | undefined;
  };
  [event.cashBuyOrderCompleted]: {
    fiatAmount: number | undefined;
    fiatCurrency: string;
    cryptoAmount: number | undefined;
    network: RampNetwork;
    /** Milliseconds from order creation to completion, derived from the backend `createdTime`/`completedTime`. */
    timeToUsdcMs: number;
  };
  [event.cashBuyOrderFailed]: {
    orderId: string;
    failureReason: OrderFailureReason | null;
    errorCode: 'PAYMENT_REJECTED' | 'GENERIC';
  };
  [event.cashWalletCheckFailed]: {
    reason: TelemetryErrorReason;
  };
  [event.cashPhoneSubmitted]: {
    mode: 'signup' | 'resume' | 'recovery';
  };
  [event.cashPhoneSubmitFailed]: {
    reason: TelemetryErrorReason;
  };
  [event.cashPhoneResendFailed]: {
    reason: TelemetryErrorReason;
    mode: 'signup' | 'resume' | 'recovery';
  };
  [event.cashPhoneAlreadyRegistered]: {
    outcome: 'alreadyRegistered' | 'registeredWithPasskey';
  };
  [event.cashExistingAccountRecoverySelected]: undefined;
  [event.cashLostPasskeyRecoverySelected]: {
    intent: CashAuthIntent['kind'];
  };
  [event.cashPhoneVerified]: {
    mode: 'signup' | 'resume' | 'recovery';
  };
  [event.cashPhoneVerifyFailed]: {
    reason: TelemetryErrorReason;
    mode: 'signup' | 'resume' | 'recovery';
  };
  [event.cashKycSubmitted]: undefined;
  [event.cashKycApproved]: undefined;
  [event.cashKycAwaitingDecision]: {
    source: 'submit' | 'resume' | 'return';
  };
  [event.cashKycFailed]: {
    reason: TelemetryErrorReason | 'rejected' | 'state_not_supported';
  };
  [event.cashPasskeySubmitted]: undefined;
  [event.cashPasskeyAdded]: undefined;
  [event.cashPasskeyFailed]: {
    reason: TelemetryErrorReason;
  };
  [event.cashCardLinked]: {
    /** Display brand of the linked card, e.g. "Visa". */
    brand: string;
  };
  [event.cashCardLinkFailed]: {
    reason: TelemetryErrorReason;
  };
  [event.cashWalletLinkPrompted]: undefined;
  [event.cashWalletLinked]: undefined;
  [event.cashWalletLinkFailed]: {
    reason: TelemetryErrorReason;
  };
  [event.cashSignInSubmitted]: {
    trigger: CashSignInTrigger;
  };
  [event.cashSignInSucceeded]: {
    trigger: CashSignInTrigger;
  };
  [event.cashSignInFailed]: {
    trigger: CashSignInTrigger;
    reason: TelemetryErrorReason | 'timeout';
  };
  [event.cashSignInCancelled]: {
    trigger: CashSignInTrigger;
  };
  [event.rewardsPressedPendingEarningsCard]: undefined;
  [event.rewardsPressedAvailableCard]: undefined;
  [event.rewardsPressedPositionCard]: { position: number };
  [event.rewardsPressedSwappedCard]: undefined;
  [event.rewardsPressedBridgedCard]: undefined;
  [event.rewardsPressedLeaderboardItem]: { ens?: string };

  [event.wcNewPairing]: {
    dappName: string;
    dappUrl: string;
    connector?: string;
  };
  [event.wcNewPairingTimeout]: undefined;
  [event.wcNewSessionApproved]: {
    dappName: string;
    dappUrl: string;
  };
  [event.wcNewSessionTimeout]: undefined;
  [event.wcNewSessionRejected]: {
    dappName: string;
    dappUrl: string;
  };
  [event.wcShowingSigningRequest]: {
    dappName: string;
    dappUrl: string;
  };
  [event.wcRequestFailed]: {
    type: 'session_proposal' | 'session_request' | 'read only wallet' | 'method not supported' | 'invalid namespaces' | 'dapp browser';
    reason: string;
    method?: string;
  };

  /**
   * Triggered when user opens external dapp website from position detail sheet.
   */
  [event.positionsOpenedExternalDapp]: {
    dapp: string; // Canonical protocol (e.g., "uniswap")
    protocol: string; // With version (e.g., "uniswap-v3")
    url: string;
    positionsUSDValue?: string; // Only when currency is not USD
    positionsValue: string;
    positionsCurrency: string;
  };
  /**
   * Triggered when user opens position detail sheet from position card.
   */
  [event.positionsOpenedSheet]: {
    dapp: string; // Canonical protocol (e.g., "uniswap")
    protocol: string; // With version (e.g., "uniswap-v3")
    positionsUSDValue?: string; // Only when currency is not USD
    positionsValue: string;
    positionsCurrency: string;
  };
  /**
   * Triggered when user opens an asset detail sheet from within a position (deposit, stake, borrow, reward, or pool).
   */
  [event.positionsOpenedAsset]: {
    dapp: string; // Canonical protocol (e.g., "uniswap")
    protocol: string; // With version (e.g., "uniswap-v3")
    type: 'deposit' | 'stake' | 'borrow' | 'reward' | 'pool';
    name?: string; // Optional display name for the position
    assetSymbol: string;
    assetAddress: string;
    assetValueUSD?: string; // Only when currency is not USD
    assetValue: string;
    assetCurrency: string;
    positionsUSDValue?: string; // Only when currency is not USD
    positionsValue: string;
    positionsCurrency: string;
  };

  [event.appIconUnlockSheetViewed]: {
    appIcon: UnlockableAppIconKey;
  };
  [event.appIconUnlockSheetCTAPressed]: {
    appIcon: UnlockableAppIconKey;
  };
  [event.txRequestShownSheet]: {
    source: RequestSource;
  };
  [event.txRequestApprove]: {
    requestType: 'transaction' | 'signature';
    source: RequestSource;
    dappName: string;
    dappUrl: string;
    isHardwareWallet: boolean;
    network: Network;
  };
  [event.txRequestReject]: {
    source: RequestSource;
    requestType: 'transaction' | 'signature';
    isHardwareWallet: boolean;
  };
  [event.addNewWalletGroupName]: {
    name: string;
  };

  // swaps related events
  [event.swapsGasUpdatedPrice]: { gasPriceOption: string };
  [event.swapsSelectedAsset]: {
    asset: ParsedSearchAsset | ExtendedAnimatedAssetWithColors | null;
    otherAsset: ParsedSearchAsset | ExtendedAnimatedAssetWithColors | null;
    type: SwapAssetType;
  };

  [event.swapsSearchedForToken]: {
    query: string;
    type: 'input' | 'output';
  };

  [event.swapsChangedChainId]: {
    inputAsset: ParsedSearchAsset | ExtendedAnimatedAssetWithColors | null;
    type: 'input' | 'output';
    chainId: ChainId | undefined;
  };

  [event.swapsFlippedAssets]: {
    inputAmount: string | number;
    previousInputAsset: { address: string; chainId: ChainId; symbol: string } | null;
    previousOutputAsset: { address: string; chainId: ChainId; symbol: string } | null;
  };

  [event.swapsToggledDegenMode]: {
    enabled: boolean;
  };

  [event.swapsReceivedQuote]: {
    inputAsset: ParsedSearchAsset | ExtendedAnimatedAssetWithColors | null;
    outputAsset: ParsedSearchAsset | ExtendedAnimatedAssetWithColors | null;
    quote: Quote | CrosschainQuote | QuoteError | null;
  };

  [event.swapsSubmitted]: SwapEventParameters<'swap' | 'crosschainSwap'>;
  [event.swapsFailed]: SwapsEventFailedParameters<'swap' | 'crosschainSwap'>;
  [event.swapsSucceeded]: SwapsEventSucceededParameters<'swap' | 'crosschainSwap'>;
  [event.insufficientNativeAssetForAction]: {
    type: string;
    nativeAssetSymbol: string | undefined;
  };

  [event.swapsQuoteFailed]: {
    error_code: number | undefined;
    reason: string;
    inputAsset: { symbol: string; address: string; chainId: ChainId };
    inputAmount: string | number;
    outputAsset: { symbol: string; address: string; chainId: ChainId };
    outputAmount: string | number | undefined;
  };

  [event.browserTrendingDappClicked]: {
    name: string;
    url: string;
    hasClickedBefore: boolean;
    index: number;
  };
  [event.browserAddFavorite]: FavoritedSite;
  [event.browserTapFavorite]: FavoritedSite;

  [event.performanceTimeToSign]: {
    screen: Screen;
    completedAt: number;
    elapsedTime: number;
    totalElapsedTime: number;
    error?: string;
  };

  [event.performanceTimeToSignOperation]: AnyPerformanceLog;

  [event.addFavoriteToken]: {
    address: SupportedAssetAddress;
    chainId: SupportedChainId;
    name: string;
    symbol: string;
  };

  [event.watchWallet]: {
    addressOrEnsName: string;
    address: string;
  };

  [event.claimClaimableSucceeded]: {
    claimableId: string;
    claimableType: 'transaction' | 'multi_transaction' | 'sponsored' | 'rainbowCoin';
    chainId: ChainId;
    assets: {
      symbol: string;
      address: string;
      amount: string;
    }[];
    outputAsset: {
      symbol: string;
      address: string;
    };
    outputChainId: ChainId;
    isSwapping: boolean;
    usdValue: string;
  };

  [event.claimClaimableFailed]: {
    claimableId: string;
    claimableType: 'transaction' | 'sponsored' | 'rainbowCoin';
    chainId: ChainId;
    assets: {
      symbol: string;
      address: string;
      amount: string;
    }[];
    isSwapping: boolean;
    outputAsset: {
      symbol: string;
      address: string;
    };
    outputChainId: ChainId;
    failureStep: 'claim' | 'swap' | 'unknown';
    usdValue: string;
    errorMessage: string;
  };

  [event.claimablePanelOpened]: {
    claimableId: string;
    claimableType: 'transaction' | 'multi_transaction' | 'sponsored' | 'rainbowCoin';
    chainId: ChainId;
    assets: {
      symbol: string;
      address: string;
      amount: string;
    }[];
    usdValue: string;
  };

  [event.errorBoundary]: { error: unknown; componentStack: string | undefined; eventId: string };
  [event.errorBoundaryReset]: { error: unknown; componentStack: string | null | undefined; eventId: string };

  [event.tokenDetailsErc20]: {
    token: {
      address: string;
      chainId: ChainId;
      symbol: string;
      name: string;
      icon_url: string | undefined;
      price: number | undefined;
    };
    eventSentAfterMs: number;
    available_data: {
      chart: boolean;
      description: boolean;
      iconUrl: boolean;
    };
  };
  [event.tokenDetailsNFT]: {
    token: {
      isPoap: boolean;
      isParty: boolean;
      isENS: boolean;
      address: string;
      chainId: ChainId;
      name: string;
      image_url: string | null | undefined;
    };
    eventSentAfterMs: number;
    available_data: { description: boolean; image_url: boolean };
  };

  [event.tokenList]: {
    screen: 'wallet' | 'swap' | 'send' | 'discover';
    total_tokens: number;
    no_icon: number;
    no_price?: number;
    query?: string; // query is only sent for the swap screen
  };

  // token launcher
  [event.tokenLauncherStepChanged]: {
    step: string;
  };
  [event.tokenLauncherWalletLoadFailed]: {
    error: string;
  };
  [event.tokenLauncherImageUploadFailed]: {
    error: string;
    url?: string;
    isModerated?: boolean;
  };
  [event.tokenLauncherCreationFailed]: TokenLauncherAnalyticsParams & {
    error: string;
    operation?: string;
    source?: string;
    transactionHash?: string;
  };
  [event.tokenLauncherAbandoned]: TokenLauncherAnalyticsParams;
  [event.tokenLauncherTokenCreated]: TokenLauncherAnalyticsParams;
  [event.tokenLauncherSharePressed]: TokenLauncherAnalyticsParams & {
    url: string;
  };

  [event.networkStatusOffline]: undefined;
  [event.networkStatusReconnected]: undefined;

  // wallet initialization
  [event.walletCreateSucceeded]: WalletCreateEventParams;
  [event.walletCreateFailed]: WalletCreateEventParams & {
    error: string;
  };
  [event.walletInitializationFailed]: {
    error: string;
    walletStatus: string;
  };

  // performance
  [event.performanceInitializeWallet]: {
    walletStatus: string;
    durationInMs: number;
    performanceTrackingVersion: number;
  };
  [event.performanceReport]: {
    reportName: string;
    segments: Record<string, number>;
    durationInMs: number;
    performanceTrackingVersion: number;
    data: Record<string, unknown>;
  };

  // discover screen
  [event.timeSpentOnDiscoverScreen]: {
    durationInMs: number;
  };
  [event.discoverCardPressed]: {
    placementId: Placement['id'];
    placementSource: Placement['source'];
    placementTitle: string;
    itemOrder: number;
    itemId: PlacementItem['id'];
    marketId: string;
    marketName: string;
    marketSlug?: string;
    marketSymbol?: string;
    marketType: Placement['type'];
  };
  [event.discoverTabPressed]: {
    sectionTitle: string;
    sectionId: SectionId;
    wasActive: boolean;
  };
  [event.discoverPredictionOrderPressed]: {
    placementId: Placement['id'];
    itemId: PlacementItem['id'];
    marketId: PolymarketMarket['id'];
    marketName: PolymarketMarket['question'];
    marketSlug: PolymarketMarket['slug'];
    outcome: PolymarketMarket['outcomes'][number];
  };
  [event.discoverSectionPressed]: {
    destination: Destination;
    display: Display;
    sectionId: SectionId;
    sectionTitle: string;
  };
  [event.discoverCarouselScrolled]: {
    display: Display;
    sectionId: SectionId;
  };
  [event.placementInteraction]: {
    id: Placement['id'];
    interactionType: 'card_press' | 'carousel_scroll';
    source: Placement['source'];
    type: Placement['type'];
    version: Placement['version'];
    display?: Display;
    sectionId?: SectionId;
    sectionTitle?: string;
    surfaceId: SurfaceId;
    itemId: PlacementItem['id'];
    itemOrder: number;
  };
  [event.surfaceInteraction]: {
    id: SurfaceId;
    version: SurfaceDocument['version'];
    display?: Display;
    destination?: Destination;
    sectionId?: SectionId;
    sectionTitle?: string;
  };
  [event.ensInitiatedRegistration]: { category: string };
  [event.ensEditedRecords]: { category: string };
  [event.ensCompletedRegistration]: { category: string };
  [event.ensExtended]: { category: string };
  [event.ensTransferredControl]: { category: string };
  [event.ensSetPrimary]: { category: string };
  [event.ensRapFailed]: { category: string; failed_action: ENSRapActionType; label: string };
  [event.ensRapStarted]: { category: string; label: string };
  [event.ensRapCompleted]: { category: string; label: string };

  [event.backupError]: { category: string; error: string; label: string };
  [event.backupSavedPassword]: undefined;
  [event.backupSkippedPassword]: undefined;
  [event.backupComplete]: { category: string; label: string };
  [event.backupConfirmed]: undefined;
  [event.backupSheetShown]: { category: string; label: string };
  [event.backupChoosePassword]: { category: string; label: string };

  [event.qrCodeScannedAddress]: undefined;
  [event.qrCodeScannedProfile]: undefined;
  [event.qrCodeScannedWalletConnect]: undefined;
  [event.qrCodeScannedInvalid]: { qrCodeData: string };

  [event.navigationAddCash]: { category: string };
  [event.navigationSwap]: { category: string };
  [event.navigationSend]: { category: string };
  [event.navigationMyQrCode]: { category: string };

  [event.walletProfileCancelled]: undefined;
  [event.walletProfileSubmitted]: undefined;

  [event.welcomeNewWallet]: undefined;
  [event.welcomeAlreadyHave]: undefined;

  [event.discoverTapSearch]: {
    category: string;
  };

  [event.applicationBecameInteractive]: undefined;
  [event.changedLanguage]: { language: string };
  [event.changedNativeCurrency]: { currency: string };
  [event.changedNetwork]: { chainId: number };
  [event.manuallyDisconnectedFromWalletConnectConnection]: { dappName: string; dappUrl: string };
  [event.receivedWcConnection]: { dappName: string; dappUrl: string; waitingTime?: string | number };
  [event.resetAssetSelectionSend]: undefined;
  [event.searchQuery]: { category: string; length: number; query: string };
  [event.showSecretView]: { category: string };
  [event.shownWalletconnectSessionRequest]: undefined;
  [event.tappedAddExistingWallet]: undefined;
  [event.tappedCreateNewWallet]: undefined;
  [event.tappedDeleteWallet]: undefined;
  [event.tappedEdit]: undefined;
  [event.tappedWatchAddress]: undefined;
  [event.toggledAnNFTAsHidden]: {
    isHidden: boolean;
    collectionContractAddress?: string | null;
    collectionName?: string | null;
  };
  [event.viewedEnsProfile]: {
    category: string;
    ens: string;
    from: string;
    address?: string;
  };
  [event.viewedProfile]: {
    category: string;
    fromRoute: string;
    name: string;
  };
  [event.showWalletProfileModalForENSAddress]: {
    address: string;
    input: string;
  };
  [event.showWalletProfileModalForUnstoppableAddress]: {
    address: string;
    input: string;
  };
  [event.showWalletProfileModalForReadOnlyWallet]: {
    ens: string;
    input: string;
  };
  [event.showWalletProfileModalForImportedWallet]: {
    address: string;
    type: string;
  };
  [event.importedSeedPhrase]: undefined;
  [event.iCloudNotEnabled]: {
    category: string;
  };
  [event.viewHowToEnableICloud]: {
    category: string;
  };
  [event.ignoreHowToEnableICloud]: {
    category: string;
  };
  [event.errorDuringICloudBackup]: {
    category: string;
    error: string;
    label: string;
  };
  [event.errorDuringGoogleDriveBackup]: {
    category: string;
    error: string;
    label: string;
  };
  [event.errorUpdatingBackupStatus]: {
    category: string;
    label: string;
  };
  [event.changedNativeCurrencyInputSend]: undefined;
  [event.changedTokenInputSend]: undefined;
  [event.sentTransaction]: {
    assetName: string;
    assetSymbol: string | undefined;
    assetAmount: number | undefined;
    usdValue: number | undefined;
    network: string;
    chainId: ChainId;
    isSponsored: boolean;
    isRecepientENS: boolean;
    isHardwareWallet: boolean;
    submitSuccessful: boolean;
  };
  [event.tappedDoneEditingWallet]: {
    wallet_label: string;
  };
  [event.tappedCancelEditingWallet]: undefined;
  [event.tappedEditWallet]: undefined;
  [event.tappedNotificationSettings]: undefined;
  [event.tappedDeleteWalletConfirm]: undefined;
  [event.tappedEdit]: undefined;
  [event.tappedDeleteWallet]: undefined;
  [event.setAppIcon]: {
    appIcon: string;
  };
  [event.tappedImportButton]: undefined;
  [event.appStoreReviewPrompted]: {
    action: string;
    promptCount: number;
  };
  [event.refreshAccountData]: {
    duration: number;
  };
  [event.pendingTransactionResolved]: {
    chainId: number;
    type: string;
    timeToResolve?: number;
  };
  [event.minedTransactionAssetsResolved]: {
    timeToResolve?: number;
  };
  [event.minedTransactionAssetsTimedOut]: {
    chainId: number;
    type: string;
  };
  [event.chartTypeChanged]: {
    chartType: ChartType;
  };
  [event.candleResolutionChanged]: {
    candleResolution: CandleResolution;
  };

  // perps
  [event.perpsOpenedPosition]: {
    market: string;
    side: PerpPositionSide;
    leverage: number;
    perpsBalance: number;
    positionSize: number;
    positionValue: number;
    entryPrice: number;
    triggerOrders: Array<{
      type: TriggerOrderType;
      price: number;
    }>;
  };
  [event.perpsClosedPosition]: {
    market: string;
    side: PerpPositionSide;
    leverage: number;
    perpsBalance: number;
    positionSize: number;
    positionValue: number;
    exitPrice: number;
    pnl: number;
    closePercentage: number;
    triggerOrders: Array<{
      type: TriggerOrderType;
      price: number;
    }>;
  };
  [event.perpsOpenPositionCanceled]: {
    market: string;
    side: PerpPositionSide;
    leverage?: number;
    perpsBalance: number;
  };
  [event.perpsOpenPositionFailed]: {
    market: string;
    side: PerpPositionSide;
    leverage?: number;
    perpsBalance: number;
    errorMessage: string;
  };
  [event.perpsClosePositionFailed]: {
    market: string;
    side: PerpPositionSide;
    leverage?: number;
    perpsBalance: number;
    errorMessage: string;
  };
  [event.perpsTriggerOrderCreated]: {
    market: string;
    side: PerpPositionSide;
    triggerOrderType: TriggerOrderType;
    triggerPrice: number;
    perpsBalance: number;
    leverage: number;
    positionValue: number;
  };
  [event.perpsTriggerOrderFailed]: {
    market: string;
    side: PerpPositionSide;
    triggerOrderType: TriggerOrderType;
    perpsBalance: number;
    errorMessage: string;
  };
  [event.perpsTriggerOrderCanceled]: {
    market: string;
    side: PerpPositionSide;
    triggerOrderType: TriggerOrderType;
    triggerPrice: number;
    perpsBalance: number;
    leverage: number;
    positionValue: number;
  };
  [event.perpsTriggerOrderCancelFailed]: {
    market: string;
    side: PerpPositionSide;
    triggerOrderType: TriggerOrderType;
    perpsBalance: number;
    errorMessage: string;
  };
  [event.perpsWithdrew]: {
    amount: number;
  };
  [event.perpsWithdrawFailed]: {
    amount: number;
    errorMessage: string;
  };
  [event.perpsAddedToPosition]: {
    market: string;
    side: PerpPositionSide;
    leverage: number;
    perpsBalance: number;
    positionSize: number;
    positionValue: number;
    entryPrice: number;
  };
  [event.perpsAddedToPositionFailed]: {
    market: string;
    side: PerpPositionSide;
    leverage: number;
    perpsBalance: number;
    errorMessage: string;
  };
  [event.perpsTradeDetailsSharePressed]: {
    market: string;
    direction: 'long' | 'short';
    pnlPercentage: number;
    pnl: string;
    netPnl: string;
    shared: boolean;
    success: boolean;
    message: string;
  };

  // linked markets
  [event.linkedMarketCardPressed]:
    | {
        sourceType: 'perp';
        sourceMarket: string;
        destinationType: 'token';
        destinationAddress: string;
        destinationChainId: ChainId;
      }
    | {
        sourceType: 'token';
        sourceAddress: string;
        sourceChainId: ChainId;
        sourceSymbol: string;
        destinationType: 'perp';
        destinationMarket: string;
      }
    | {
        sourceType: 'underlying_asset_sheet';
        underlyingAsset: string;
        destinationType: 'token';
        destinationAddress: string;
        destinationChainId: ChainId;
      }
    | {
        sourceType: 'underlying_asset_sheet';
        underlyingAsset: string;
        destinationType: 'perp';
        destinationMarket: string;
      };
  /** The Underlying Asset row on a perp's page, which opens the Underlying Asset sheet keyed by the perp's spot token */
  [event.perpUnderlyingAssetPressed]: {
    market: string;
    underlyingAsset: string;
    spotTokenAddress: string;
    spotTokenChainId: ChainId;
  };
  /** The Trade Perp button on a tokenized stock's sheet; `destination` is where the press led */
  [event.tokenTradePerpPressed]: {
    sourceAddress: string;
    sourceChainId: ChainId;
    sourceSymbol: string;
    destinationMarket: string;
    destination: 'position' | 'fund_wallet' | 'deposit' | 'new_position';
  };

  // spot p&l
  /** Variant, amounts and `lastTradeAt` are `null` when the sheet has nothing to show. */
  [event.spotPnlSheetViewed]: {
    tokenName: string;
    tokenAddress: string;
    chainId: number;
    chainName: string;
    entryPoint: SpotPnlSheetEntryPoint;
    variant: SpotPnlVariant | null;
    /** `null` when nothing purchased is held. */
    unrealizedPnlUsd: number | null;
    /** `null` when nothing was sold. */
    realizedPnlUsd: number | null;
    /** Whether the position belongs to the selected wallet. */
    isOwnWallet: boolean;
    hasEnsName: boolean;
    /** Unix seconds of the wallet's last trade or transfer of the token. */
    lastTradeAt: number | null;
  };
  [event.spotPnlPillShown]: {
    tokenAddress: string;
    chainId: number;
    variant: SpotPnlVariant;
  };

  // top holders
  [event.topHoldersShown]: {
    tokenAddress: string;
    chainId: number;
  };

  // predictions
  [event.predictionsPlaceOrder]: {
    eventSlug: string;
    marketSlug: string;
    outcome: string;
    feeAmountUsd: number;
    orderAmountUsd: number;
    tokenAmount: number;
    tokenId: string;
    orderPriceUsd: number;
    bestPriceUsd: number;
    averagePriceUsd: number;
    side: 'buy' | 'sell';
    spread?: number;
  };
  [event.predictionsPlaceOrderFailed]: {
    eventSlug: string;
    marketSlug: string;
    outcome: string;
    tokenId: string;
    side: 'buy' | 'sell';
    orderPriceUsd?: number;
    feeAmountUsd?: number;
    orderAmountUsd?: number;
    errorMessage: string;
  };
  [event.predictionsRedeemPosition]: {
    eventSlug: string;
    marketSlug: string;
    outcome: string;
    tokenId: string;
    type: 'claim' | 'burn';
    valueUsd: number;
    transactionHash: string;
    transactionId: string;
  };
  [event.predictionsRedeemPositionFailed]: {
    eventSlug: string;
    marketSlug: string;
    outcome: string;
    tokenId: string;
    type: 'claim' | 'burn';
    valueUsd: number;
    transactionHash: string | undefined;
    transactionId: string | undefined;
    transactionState: string | undefined;
    errorMessage: string;
  };
  [event.predictionsDeposit]: DepositSuccessMetadata;
  [event.predictionsDepositFailed]: DepositFailureMetadata;
  [event.predictionsWithdrawal]: WithdrawalSuccessMetadata;
  [event.predictionsWithdrawalFailed]: WithdrawalFailureMetadata;
  [event.predictionsOrderMatchFailed]: {
    orderId: string;
    eventSlug: string;
    marketSlug: string;
    outcome: string;
    tokenId: string;
    side: 'buy' | 'sell';
    reason: string;
    status: string;
    errorMessage?: string;
  };

  // rnbw rewards
  [event.rnbwRewardsClaim]: {
    chainId: number;
    intentId: string;
    claimId: string;
    claimedRnbw: string;
    claimedValueInCurrency: string;
    decimals: number;
    status: string;
    txHash?: string | null;
    tenderlyUrl?: string | null;
    durationMs: number;
    pollAttempts: number;
    platformRequestIds?: {
      intent?: string;
      claim?: string;
      status?: string;
    };
  };
  [event.rnbwRewardsClaimFailed]: {
    chainId: number;
    intentId?: string;
    claimId?: string;
    status?: string;
    errorMessage: string;
    durationMs: number;
    platformRequestIds?: {
      intent?: string;
      claim?: string;
      status?: string;
    };
  };

  // rnbw airdrop
  [event.rnbwAirdropClaim]: {
    chainId: number;
    claimId: string;
    claimedRnbw: string;
    claimedValueInCurrency: string;
    decimals: number;
    status: string;
    txHash?: string;
    tenderlyUrl?: string;
    durationMs: number;
    pollAttempts: number;
    platformRequestIds: {
      claim?: string;
      status?: string;
    };
  };
  [event.rnbwAirdropClaimFailed]: {
    chainId: number;
    claimId?: string;
    status?: string;
    errorMessage: string;
    durationMs: number;
    platformRequestIds: {
      claim?: string;
      status?: string;
    };
  };

  // rnbw staking
  [event.rnbwStakingStake]: {
    chainId: number;
    amount: string;
    amountFromWallet: string;
    amountFromRewards: string;
    executionMode: 'sponsored' | 'manual' | 'claim_only';
    claimToDestination: 'staking' | 'wallet';
    claimFulfillsStake: boolean;
  };
  [event.rnbwStakingStakeFailed]: {
    chainId: number;
    amount: string;
    executionMode?: 'sponsored' | 'manual' | 'claim_only';
    claimToDestination?: 'staking' | 'wallet';
    claimFulfillsStake?: boolean;
    errorMessage: string;
  };
  [event.rnbwStakingUnstake]: {
    chainId: number;
    executionMode: 'sponsored' | 'manual';
    txHash?: string;
    executionId?: string;
    stakedAmount: string;
    expectedExitFee: string;
    expectedReceiveAmount: string;
    pnl: string;
  };
  [event.rnbwStakingUnstakeFailed]: {
    chainId: number;
    executionMode?: 'sponsored' | 'manual';
    stakedAmount?: string;
    errorMessage: string;
  };
};
