import { type RefObject } from 'react';
import { type ScrollView } from 'react-native';

import { type NavigatorScreenParams } from '@react-navigation/native';
import { type createStackNavigator } from '@react-navigation/stack';
import { type SharedValue } from 'react-native-reanimated';
import { type Address } from 'viem';

import { type SwapsParams } from '@/__swaps__/screens/Swap/navigateToSwaps';
import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { type CardType } from '@/components/cards/GenericCard';
import { type LearnCardKey, type LearnCategory } from '@/components/cards/utils/types';
import { type TextProps } from '@/design-system';
import { type ParsedAddressAsset } from '@/entities/tokens';
import { type PendingTransaction, type RainbowTransaction } from '@/entities/transactions';
import { type UniqueAsset } from '@/entities/uniqueAssets';
import { type UnlockableAppIconKey } from '@/features/app-icon/models/appIcons';
import { type BackupFile, type CloudBackups } from '@/features/backup/backupFile';
import { type ActiveTabRef } from '@/features/dapp-browser/types';
import { type RequestData, type RequestSource } from '@/features/dapp-request/types';
import { type RevokeReason } from '@/features/delegation/types/revokeReason';
import { type ENSProfile } from '@/features/ens/types/profile';
import { type REGISTRATION_MODES } from '@/features/ens/utils/helpers';
import { type GasTrend } from '@/features/gas/utils/meteorology';
import { type LEDGER_ERROR_CODES } from '@/features/hardware-wallet/utils/ledger';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { type HlTrade, type PerpMarket, type PerpsPosition, type TriggerOrderSource, type TriggerOrderType } from '@/features/perps/types';
import { type PolymarketPosition } from '@/features/polymarket/types';
import { type PolymarketEvent, type PolymarketMarket, type PolymarketMarketEvent } from '@/features/polymarket/types/polymarket-event';
import { type RainbowPosition } from '@/features/positions/types';
import { type PolymarketOutcome } from '@/features/sports/core/generated/external/sports/payload';
import { type SpotPnlSheetEntryPoint, type WalletTokenTrades } from '@/features/spot-pnl/core/spotPnl';
import { type Checkbox } from '@/features/transfer/screens/SendConfirmationSheet';
import { type WalletconnectApprovalSheetRouteParams, type WalletconnectResultType } from '@/features/wallet-connect/types';
import { type RainbowWallet } from '@/features/wallet/types';
import { type TokenColors } from '@/graphql/__generated__/metadata';
import type walletBackupStepTypes from '@/helpers/walletBackupStepTypes';
import type WalletBackupTypes from '@/helpers/walletBackupTypes';
import { type WalletConnectApprovalSheetType } from '@/helpers/walletConnectApprovalSheetTypes';
import { type ChartTime } from '@/hooks/charts/useChartInfo';
import { type Route } from '@/navigation/routesNames';
import type Routes from '@/navigation/routesNames';
import { type WalletNotificationSettings } from '@/notifications/settings/types';
import { type Contact } from '@/redux/contacts';
import { type Claimable, type RainbowClaimable } from '@/resources/addys/claimables/types';
import { type ExpandedSheetParamAsset } from '@/screens/expandedAssetSheet/context/ExpandedAssetSheetContext';
import { type InfoTextPart } from '@/screens/expandedAssetSheet/utils/assetClassification';
import { type ResponseByTheme } from '@/theme/types';
import { type AreAllKeysOptional, type ExtractOptionalKeys } from '@/types/objects';

export type PortalSheetProps = {
  children: React.FC;
  sheetHeight?: number;
};

export type PartialNavigatorConfigOptions = Pick<Partial<Parameters<ReturnType<typeof createStackNavigator>['Screen']>[0]>, 'options'>;

interface ExplainSheetBaseParams {
  onClose?: () => void;
}

export type ExplainSheetType =
  | 'network'
  | 'op_rewards_airdrop_timing'
  | 'op_rewards_amount_distributed'
  | 'op_rewards_bridge'
  | 'op_rewards_swap'
  | 'op_rewards_position'
  | 'output_disabled'
  | 'gas'
  | 'ens_primary_name'
  | 'ens_manager'
  | 'ens_owner'
  | 'ens_resolver'
  | 'ens_configuration'
  | 'ensOnChainDataWarning'
  | 'currentBaseFeeStable'
  | 'currentBaseFeeFalling'
  | 'currentBaseFeeRising'
  | 'currentBaseFeeSurging'
  | 'currentBaseFeeNotrend'
  | 'maxBaseFee'
  | 'minerTip'
  | 'sending_funds_to_contract'
  | 'verified'
  | 'unverified'
  | 'failed_wc_connection'
  | 'failed_wc_invalid_methods'
  | 'failed_wc_invalid_chains'
  | 'failed_wc_invalid_chain'
  | 'backup'
  | 'rainbow_fee'
  | 'f2cSemiSupportedAssetPurchased'
  | 'insufficientLiquidity'
  | 'feeOnTransfer'
  | 'noRouteFound'
  | 'noQuote'
  | 'crossChainGas'
  | 'availableNetworks'
  | 'obtainL2Assets'
  | 'routeSwaps'
  | 'slippage'
  | 'smart_wallet_activation'
  | 'token_allocation';

interface ExplainSheetNativeAssetInfo {
  symbol?: string;
  icon_url?: string;
  iconURL?: string;
  colors?: TokenColors;
}

interface ExplainSheetCurrencyInfo {
  chainId: ChainId;
  symbol: string;
  icon_url?: string;
  iconURL?: string;
  colors?: TokenColors;
}

interface ExplainSheetTokenAllocationSection {
  title: string;
  value: string;
  description: string;
}

export interface CurrentBaseFeeParams {
  currentGasTrend: GasTrend;
  currentBaseFee: string;
}

export interface CurrentBaseFeeTypes {
  currentBaseFeeStable: CurrentBaseFeeParams;
  currentBaseFeeFalling: CurrentBaseFeeParams;
  currentBaseFeeRising: CurrentBaseFeeParams;
  currentBaseFeeSurging: CurrentBaseFeeParams;
  currentBaseFeeNotrend: CurrentBaseFeeParams;
}

export const gasTrendToTrendType: Record<GasTrend, keyof CurrentBaseFeeTypes> = {
  notrend: 'currentBaseFeeNotrend',
  rising: 'currentBaseFeeRising',
  falling: 'currentBaseFeeFalling',
  stable: 'currentBaseFeeStable',
  surging: 'currentBaseFeeSurging',
} as const;

export type CurrentBaseFeeTypeKey = keyof CurrentBaseFeeTypes;

export type PerpsRoute = typeof Routes.PERPS_ACCOUNT_SCREEN | typeof Routes.PERPS_SEARCH_SCREEN | typeof Routes.PERPS_NEW_POSITION_SCREEN;
export type PolymarketRoute =
  | typeof Routes.POLYMARKET_ACCOUNT_SCREEN
  | typeof Routes.POLYMARKET_BROWSE_EVENTS_SCREEN
  | typeof Routes.POLYMARKET_SEARCH_SCREEN;
export type CashDepositSetupRoute =
  | typeof Routes.CASH_SETUP_PHONE
  | typeof Routes.CASH_SETUP_CONFIRM_PHONE
  | typeof Routes.CASH_SETUP_IDENTITY
  | typeof Routes.CASH_SETUP_SSN
  | typeof Routes.CASH_SETUP_REVIEW
  | typeof Routes.CASH_SETUP_PASSKEY
  | typeof Routes.CASH_SETUP_ALL_DONE
  | typeof Routes.CASH_SETUP_CARD_DETAILS
  | typeof Routes.CASH_SETUP_CARD_ADDED;

export interface ExplainSheetParameterMap extends CurrentBaseFeeTypes {
  network: { chainId: ChainId };
  op_rewards_airdrop_timing: Record<string, never>;
  op_rewards_amount_distributed: Record<string, never>;
  op_rewards_bridge: { percent?: number };
  op_rewards_swap: { percent?: number };
  op_rewards_position: Record<string, never>;
  output_disabled: {
    inputToken: string | undefined;
    outputToken: string | undefined;
    isCrosschainSwap?: boolean;
    isBridgeSwap?: boolean;
    fromChainId?: ChainId;
    toChainId?: ChainId;
  };
  gas: {
    chainId: ChainId;
    nativeAsset?: ExplainSheetNativeAssetInfo;
  };
  ens_primary_name: Record<string, never>;
  ens_manager: Record<string, never>;
  ens_owner: Record<string, never>;
  ens_resolver: Record<string, never>;
  ens_configuration: Record<string, never>;
  ensOnChainDataWarning: Record<string, never>;
  maxBaseFee: Record<string, never>;
  minerTip: Record<string, never>;
  sending_funds_to_contract: Record<string, never>;
  verified: Record<string, never>;
  unverified: { asset: ParsedAddressAsset | UniqueAsset | SwapTokenListAsset };
  failed_wc_connection: Record<string, never>;
  failed_wc_invalid_methods: Record<string, never>;
  failed_wc_invalid_chains: Record<string, never>;
  failed_wc_invalid_chain: Record<string, never>;
  backup: Record<string, never>;
  rainbow_fee: { feePercentage?: number | string };
  f2cSemiSupportedAssetPurchased: Record<string, never>;
  insufficientLiquidity: Record<string, never>;
  feeOnTransfer: { inputCurrency: ExplainSheetCurrencyInfo };
  noRouteFound: Record<string, never>;
  noQuote: {
    inputCurrency?: ExplainSheetCurrencyInfo;
    outputCurrency?: ExplainSheetCurrencyInfo;
  };
  crossChainGas: {
    inputCurrency?: ExplainSheetCurrencyInfo;
    outputCurrency?: ExplainSheetCurrencyInfo;
  };
  availableNetworks: {
    tokenSymbol?: string;
    chainIds?: ChainId[];
  };
  obtainL2Assets: {
    chainId: ChainId;
    networkName?: string;
    assetName?: string;
  };
  routeSwaps: Record<string, never>;
  slippage: Record<string, never>;
  smart_wallet_activation: {
    chainId: ChainId;
    nativeAsset?: ExplainSheetNativeAssetInfo;
  };
  token_allocation: { sections: ExplainSheetTokenAllocationSection[] };
}

export type ExplainSheetParams<T extends ExplainSheetType> = ExplainSheetBaseParams & {
  type: T;
} & (ExplainSheetParameterMap[T] extends Record<string, never> ? object : ExplainSheetParameterMap[T]);

export type ExplainSheetRouteParams = {
  [K in ExplainSheetType]: ExplainSheetParams<K>;
}[ExplainSheetType];

export type ImportFlowContext = 'onboarding' | 'in_app';

type AddWalletNavigatorParams = {
  type?: 'import' | 'watch';
  isFirstWallet: boolean;
  flowContext?: ImportFlowContext;
};

export type HardwareWalletTxParams = {
  submit: () => Promise<void> | void;
};

export type PairHardwareWalletNavigatorParams = {
  entryPoint?: typeof Routes.ADD_WALLET_SHEET | typeof Routes.IMPORT_OR_WATCH_WALLET_SHEET;
  flowContext?: ImportFlowContext;
  isFirstWallet?: boolean;
};

export type ModalParams = {
  actionType?: 'Import' | 'Create' | 'Switch';
  additionalPadding?: boolean;
  address?: string | undefined;
  asset?: (ParsedAddressAsset | UniqueAsset)[];
  color?: number | null;
  forceColor?: string | null;
  isNewProfile?: boolean;
  contact?: Contact | undefined;
  ens?: string | undefined;
  numWalletGroups?: number;
  nickname?: string | undefined;
  type: 'contact_profile' | 'wallet_profile' | 'send' | 'request' | 'new_wallet_group' | 'dev_test_backup';
  onRefocusInput?: () => void;
  onCloseModal?: ({ color, name, image }: { color: number; name: string; image?: string }) => void;
  profile?: { image?: string; name: string; color?: number | null };
  withoutStatusBar?: boolean;
  isFromSettings?: boolean;
  onCancel?: () => void;
};

export type SignTransactionSheetParams = {
  transactionDetails: RequestData;
  onSuccess: (result: string) => Promise<void> | void;
  onCancel: (error?: Error) => Promise<void> | void;
  onCloseScreen: (canceled: boolean) => void;
  chainId: ChainId;
  address: string | undefined;
  source: RequestSource;
};

export type SettingsStackParams = {
  [Routes.SETTINGS_SECTION]: undefined;
  [Routes.SETTINGS_SECTION_APP_ICON]: undefined;
  [Routes.SETTINGS_SECTION_BACKUP]:
    | {
        walletId?: string;
        initialRoute?: string;
      }
    | undefined;
  [Routes.SETTINGS_SECTION_CURRENCY]: undefined;
  [Routes.SETTINGS_SECTION_DEV]: undefined;
  [Routes.SETTINGS_SECTION_LANGUAGE]: undefined;
  [Routes.SETTINGS_SECTION_NETWORK]: undefined;
  [Routes.SETTINGS_SECTION_NOTIFICATIONS]: undefined;
  [Routes.SETTINGS_SECTION_PRIVACY]: undefined;
  [Routes.SETTINGS_SECTION_SUPPORT]: undefined;
  [Routes.SETTINGS_SECTION_SUPPORT_CATEGORY_PICKER]: {
    title: string;
  };
  [Routes.SECRET_WARNING]: {
    title: string;
    walletId: string;
    privateKeyAddress?: string;
    isBackingUp?: boolean;
    backupType?: keyof typeof WalletBackupTypes;
  };
  [Routes.WALLET_NOTIFICATIONS_SETTINGS]: {
    address: string;
    title: string;
    notificationSettings: WalletNotificationSettings;
  };
};

export type SendParams = {
  asset?: ParsedAddressAsset | UniqueAsset;
  address?: string;
  nativeAmount?: string;
  fromProfile?: boolean;
  shouldShowChecks?: boolean;
};

export type SettingsSheetParams = {
  initialRoute?: keyof SettingsStackParams;
};

type ParamsByRoute = {
  [Routes.CHANGE_WALLET_SHEET]: {
    watchOnly?: boolean;
    currentAccountAddress?: string;
    onChangeWallet?: (address: Address, wallet: RainbowWallet) => void;
    hideReadOnlyWallets?: boolean;
  };
  [Routes.WALLET_NOTIFICATIONS_SETTINGS]: {
    address: string;
    title: string;
    notificationSettings: WalletNotificationSettings;
  };
  [Routes.SPEED_UP_AND_CANCEL_BOTTOM_SHEET]: {
    accentColor?: string;
    tx: PendingTransaction;
    type: 'speed_up' | 'cancel';
  };
  [Routes.SPEED_UP_AND_CANCEL_SHEET]: {
    accentColor?: string;
    tx: PendingTransaction;
    type: 'speed_up' | 'cancel';
  };
  [Routes.SWIPE_LAYOUT]: NavigatorScreenParams<{
    [Routes.WALLET_SCREEN]: undefined;
  }>;
  [Routes.SETTINGS_SECTION_BACKUP]: {
    walletId?: string;
    initialRoute?: string;
  };
  [Routes.SETTINGS_SECTION_SUPPORT_CATEGORY_PICKER]: {
    title: string;
  };
  [Routes.BACKUP_SHEET]: {
    isFromWalletReadyPrompt?: boolean;
    nativeScreen?: boolean;
    selectedBackup?: BackupFile;
    step: string;
    walletId?: string;
    onSuccess?: (password: string) => Promise<void>;
    onCancel?: () => Promise<void>;
  };
  [Routes.BACKUP_SCREEN]: {
    nativeScreen: boolean;
    step: string;
    walletId: string;
  };
  [Routes.SEND_CONFIRMATION_SHEET]: {
    amountDetails: {
      assetAmount: string;
      isSufficientBalance: boolean;
      nativeAmount: string;
    };
    asset: ParsedAddressAsset | UniqueAsset;
    callback: (props?: { ens?: { setAddress: boolean; transferControl: boolean; clearRecords: boolean } }) => Promise<boolean | undefined>;
    checkboxes: Checkbox[];
    ensProfile: ENSProfile;
    isENS: boolean;
    isL2: boolean;
    isSponsored?: boolean;
    isUniqueAsset: boolean;
    chainId: ChainId;
    profilesEnabled: boolean;
    to: string;
    toAddress: string;
  };
  [Routes.EXPLAIN_SHEET]: ExplainSheetRouteParams;
  [Routes.PORTAL]: PortalSheetProps;
  [Routes.ENS_CONFIRM_REGISTER_SHEET]: {
    externalAvatarUrl?: string | null;
    longFormHeight?: number;
    mode?: REGISTRATION_MODES;
    name?: string;
    ensName?: string;
  };
  [Routes.ENS_INTRO_SHEET]: {
    contentHeight?: number;
    onSearchForNewName?: () => void;
    onSelectExistingName?: () => void;
  };
  [Routes.PROFILE_SHEET]: {
    address: string;
    fromRoute: string;
  };
  [Routes.PROFILE_PREVIEW_SHEET]: {
    address: string;
    descriptionProfilePreviewHeight: number;
    fromRoute: string;
  };
  [Routes.AVATAR_BUILDER_WALLET]: {
    initialAccountColor: number;
    initialAccountName: string;
  };
  [Routes.AVATAR_BUILDER]: {
    initialAccountColor: number;
    initialAccountName: string;
  };
  [Routes.TRANSACTION_DETAILS]: {
    transaction: RainbowTransaction;
  };
  [Routes.REGISTER_ENS_NAVIGATOR]: {
    ensName?: string;
    mode?: REGISTRATION_MODES;
    autoFocusKey?: string;
    externalAvatarUrl?: string | null;
    sheetRef?: RefObject<ScrollView>;
  };
  [Routes.SELECT_UNIQUE_TOKEN_SHEET]: {
    onSelect: (asset: UniqueAsset) => void;
    springDamping?: number;
    topOffset?: number;
  };
  [Routes.EXTERNAL_LINK_WARNING_SHEET]: {
    url: string;
    onClose?: () => void;
  };
  [Routes.APP_ICON_UNLOCK_SHEET]: {
    appIconKey: UnlockableAppIconKey;
  };
  [Routes.CUSTOM_GAS_SHEET]: {
    asset?: Partial<ParsedAddressAsset>;
    fallbackColor?: string;
    focusTo: string | null;
    openCustomOptions: (focusTo: string) => void;
    speeds: string[];
    type: 'custom_gas';
  };
  [Routes.CHECK_IDENTIFIER_SCREEN]: {
    step: (typeof walletBackupStepTypes)[keyof typeof walletBackupStepTypes];
    onSuccess: () => Promise<void>;
    onFailure: () => Promise<void>;
  };
  [Routes.SWAP]: SwapsParams & {
    action?: 'open_swap_settings';
  };
  [Routes.CLAIM_CLAIMABLE_PANEL]: {
    claimable: Claimable;
  };
  [Routes.WALLET_CONNECT_APPROVAL_SHEET]: WalletconnectApprovalSheetRouteParams & {
    type?: WalletConnectApprovalSheetType;
  };
  [Routes.WALLET_CONNECT_REDIRECT_SHEET]: {
    type: WalletconnectResultType;
    cb?: () => void;
  };
  [Routes.PIN_AUTHENTICATION_SCREEN]: {
    onCancel: () => void;
    onSuccess: (pin: string | undefined) => void;
    validPin: string | undefined;
  };
  [Routes.EXPANDED_ASSET_SHEET]: {
    longFormHeight?: number;
    type: 'unique_token';
    asset: ParsedAddressAsset | UniqueAsset;
    backgroundOpacity?: number;
    cornerRadius?: 'device' | 'small' | 'medium' | 'large';
    external?: boolean;
    springDamping?: number;
    topOffset?: number;
    transitionDuration?: number;
    focusTo?: 'focusToMinerTip';
    chartType?: ChartTime;
  };
  [Routes.EXPANDED_ASSET_SHEET_V2]: {
    address: string;
    chainId: ChainId;
    asset: ExpandedSheetParamAsset;
    hideClaimSection?: boolean;
    chartType?: ChartTime;
    /** The perp market of the stock the token tracks, when the opener knows it, so the footer doesn't change on load */
    stockPerpSymbol?: string;
  };
  [Routes.POSITION_SHEET]: {
    position: RainbowPosition;
  };
  [Routes.NETWORK_SELECTOR]: {
    selected: SharedValue<SupportedChainId> | SharedValue<SupportedChainId | undefined> | SupportedChainId | undefined;
    setSelected: (chainId: SupportedChainId | undefined) => void;
    onClose?: VoidFunction;
    fillPinnedSection?: boolean;
    canSelect?: boolean;
    canEdit?: boolean;
    canSelectAllNetworks?: boolean;
    allowedNetworks?: SupportedChainId[];
    goBackOnSelect?: boolean;
    title?: string;
    actionButton?: {
      color?: TextProps['color'];
      icon?: string;
      weight?: TextProps['weight'];
      label: string;
      onPress?: () => void;
    };
  };
  [Routes.CLAIM_AIRDROP_SHEET]: {
    claimable: RainbowClaimable;
    hideViewTokenButton?: boolean;
  };
  [Routes.LOG_SHEET]: {
    data: {
      title: string;
      message: string;
    }[];
  };
  [Routes.SEND_SHEET]: Partial<SendParams>;
  [Routes.SEND_FLOW]:
    | Partial<
        NavigatorScreenParams<{
          [Routes.SEND_SHEET]: SendParams;
          [Routes.MODAL_SCREEN]: ModalParams;
        }>
      >
    | Partial<SendParams>;
  [Routes.PAIR_HARDWARE_WALLET_AGAIN_SHEET]: HardwareWalletTxParams;
  [Routes.HARDWARE_WALLET_TX_NAVIGATOR]:
    | HardwareWalletTxParams
    | NavigatorScreenParams<{
        [Routes.PAIR_HARDWARE_WALLET_ERROR_SHEET]: {
          errorType: LEDGER_ERROR_CODES;
          deviceId?: string;
        };
      }>;
  [Routes.PAIR_HARDWARE_WALLET_SIGNING_SHEET]: {
    flowContext?: ImportFlowContext;
    shouldGoBack?: boolean;
  };
  [Routes.DIAGNOSTICS_SHEET]: {
    userPin?: string;
  };
  [Routes.SELECT_ENS_SHEET]: {
    onSelectENS: (ensName: string) => void;
  };
  [Routes.PAIR_HARDWARE_WALLET_ERROR_SHEET]: {
    errorType: LEDGER_ERROR_CODES;
    deviceId?: string;
  };
  [Routes.CONFIRM_REQUEST]: SignTransactionSheetParams;
  [Routes.SETTINGS_SHEET]: NavigatorScreenParams<SettingsStackParams> | undefined;
  [Routes.SECRET_WARNING]: {
    title: string;
    privateKeyAddress?: string;
    isBackingUp?: boolean;
    backupType?: keyof typeof WalletBackupTypes;
    walletId: string;
    secretText?: string;
  };
  [Routes.SHOW_SECRET]: {
    title: string;
    privateKeyAddress?: string;
    isBackingUp?: boolean;
    backupType?: keyof typeof WalletBackupTypes;
    walletId: string;
    secretText?: string;
  };
  [Routes.RESTORE_CLOUD_SHEET]: {
    selectedBackup: BackupFile;
  };

  [Routes.TOKEN_LAUNCHER_SCREEN]: {
    gestureEnabled?: boolean;
  };

  [Routes.LEARN_WEB_VIEW_SCREEN]: {
    category: LearnCategory;
    url: string;
    displayType: CardType;
    routeName: string;
    key: LearnCardKey;
  };

  [Routes.VIEW_CLOUD_BACKUPS]: {
    backups: CloudBackups;
    title: string;
  };

  [Routes.VIEW_WALLET_BACKUP]: {
    imported?: boolean;
    title: string;
    walletId: string;
  };

  [Routes.VIEW_WALLET_DELEGATIONS]: {
    walletId: string;
    address: Address;
    title: string;
  };

  [Routes.RESTORE_SHEET]: {
    fromSettings?: boolean;
  };
  [Routes.PAIR_HARDWARE_WALLET_NAVIGATOR]:
    | NavigatorScreenParams<{
        [Routes.PAIR_HARDWARE_WALLET_SIGNING_SHEET]: { flowContext?: ImportFlowContext; shouldGoBack?: boolean };
        [Routes.PAIR_HARDWARE_WALLET_INTRO_SHEET]: undefined;
      }>
    | PairHardwareWalletNavigatorParams
    | undefined;
  [Routes.PAIR_HARDWARE_WALLET_INTRO_SHEET]: PairHardwareWalletNavigatorParams;
  [Routes.ADD_WALLET_NAVIGATOR]:
    | NavigatorScreenParams<{
        [Routes.ADD_WALLET_SHEET]: AddWalletNavigatorParams;
        [Routes.IMPORT_OR_WATCH_WALLET_SHEET]: AddWalletNavigatorParams;
      }>
    | AddWalletNavigatorParams;
  [Routes.ADD_WALLET_SHEET]: AddWalletNavigatorParams;
  [Routes.IMPORT_OR_WATCH_WALLET_SHEET]: AddWalletNavigatorParams;
  [Routes.DAPP_BROWSER_SCREEN]: {
    url?: string;
  };
  [Routes.DAPP_BROWSER_CONTROL_PANEL]: {
    activeTabRef: RefObject<ActiveTabRef | null>;
  };
  [Routes.CHOOSE_WALLET_GROUP]: undefined;
  [Routes.MODAL_SCREEN]: ModalParams;
  [Routes.CREATE_TRIGGER_ORDER_BOTTOM_SHEET]: {
    triggerOrderType: TriggerOrderType;
    symbol: string;
    source?: TriggerOrderSource;
  };
  [Routes.CLOSE_POSITION_BOTTOM_SHEET]: {
    symbol: string;
  };
  [Routes.PERPS_NAVIGATOR]: undefined;
  [Routes.CASH_DEPOSIT_SETUP_SCREEN]: undefined;
  [Routes.CASH_SETUP_CANCEL_SHEET]: undefined;
  [Routes.CASH_ADD_WALLET_SHEET]: {
    walletAddress: Address;
    cardId: string;
    /** Fiat amount as a decimal string, e.g. "50". */
    depositAmount: string;
  };
  [Routes.CASH_PAYMENT_METHODS_SHEET]: undefined;
  [Routes.PERPS_ACCOUNT_SCREEN]:
    | {
        scrollToTop?: boolean;
      }
    | undefined;
  [Routes.PERPS_DETAIL_SCREEN]: {
    market: PerpMarket;
  };
  [Routes.PERPS_SEARCH_SCREEN]:
    | {
        type: 'newPosition' | 'search';
      }
    | undefined;
  [Routes.PERPS_EXPLAIN_SHEET]:
    | {
        onDismiss?: () => void;
      }
    | undefined;
  [Routes.PERPS_ADD_TO_POSITION_SHEET]: {
    market: PerpMarket;
    position: PerpsPosition;
  };
  [Routes.PERPS_ABOUT_SHEET]: undefined;
  [Routes.PERPS_TRADE_DETAILS_SHEET]: {
    trade: HlTrade;
  };
  [Routes.POLYMARKET_EVENT_SCREEN]:
    | { gameId: string }
    | { eventId: string; eventSlug: string; event?: PolymarketMarketEvent | PolymarketEvent };
  [Routes.POLYMARKET_MANAGE_POSITION_SHEET]: {
    position: PolymarketPosition;
  };
  [Routes.POLYMARKET_SELL_POSITION_SHEET]: {
    position: PolymarketPosition;
  };
  [Routes.POLYMARKET_MARKET_SHEET]: {
    market: PolymarketMarket;
    event: PolymarketMarketEvent | PolymarketEvent;
  };
  [Routes.POLYMARKET_NEW_POSITION_SHEET]: {
    fromRoute: Route;
    accentColor: ResponseByTheme<string>;
  } & (
    | { outcome: PolymarketOutcome }
    | {
        market: PolymarketMarket;
        outcomeIndex: number;
        event: PolymarketMarketEvent | PolymarketEvent;
      }
  );
  [Routes.POLYMARKET_MARKET_DESCRIPTION_SHEET]: {
    description: string;
  };
  [Routes.POLYMARKET_EXPLAIN_SHEET]: {
    onDismiss?: () => void;
  };
  [Routes.POLYMARKET_NAVIGATOR]: {
    // Changes on every inner-tab request, so an already-open navigator scrolls Browse back to the top.
    scrollBrowseToTopKey?: number;
  };
  [Routes.RNBW_REWARDS_CLAIM_SHEET]: undefined;
  [Routes.RNBW_REWARDS_ESTIMATE_SHEET]: {
    estimatedAmount: string;
  };
  [Routes.RNBW_STAKING_LEARN_SCREEN]: undefined;
  [Routes.RNBW_STAKING_SCREEN]: undefined;
  [Routes.RNBW_UNSTAKE_SHEET]: undefined;
  [Routes.ASSET_TYPE_INFO_SHEET]: {
    title: string;
    infoText: InfoTextPart[];
    tokenName: string;
    icon: { type: 'token'; iconUrl: string | undefined; symbol: string; chainId: ChainId } | { type: 'perp'; symbol: string };
    accentColor: string;
  };
  [Routes.UNDERLYING_ASSET_SHEET]: {
    /** A token of the underlying asset, which keys its listings */
    address: string;
    chainId: ChainId;
    name: string;
    iconUrl: string | undefined;
    accentColor: string;
    /** The screen beneath the sheet: the token at `address`, or a perp */
    viewing: { type: 'token' } | { type: 'perp'; symbol: string };
  };
  [Routes.SPOT_PNL_SHEET]: {
    address: string;
    chainId: ChainId;
    /** Defaults to the selected wallet. */
    walletAddress?: string;
    /** The wallet's ENS name when already resolved, shown for wallets that are not the user's. */
    ensName?: string;
    /** The wallet's trades when already fetched, shown instead of fetching them. Ignored for the selected wallet, whose balance they could predate. */
    trades?: WalletTokenTrades;
    entryPoint: SpotPnlSheetEntryPoint;
  };
  [Routes.REVOKE_DELEGATION_PANEL]: {
    address: Address;
    delegationsToRevoke: Array<{
      chainId: number;
      // Optional in simulated/debug revoke flows
      contractAddress?: Address;
    }>;
    onSuccess?: () => void;
    revokeReason?: RevokeReason;
  };
};

/**
 * Computes whether the `params` argument may be omitted when navigating to a `Route`.
 */
type AreRouteParamsOptional<K extends keyof ParamsByRoute> = [undefined] extends [ParamsByRoute[K]]
  ? true
  : [ParamsByRoute[K]] extends [NavigatorScreenParams<unknown>]
    ? true
    : [ParamsByRoute[K]] extends [object]
      ? AreAllKeysOptional<ParamsByRoute[K]>
      : false;

/**
 * Routes with explicitly required params.
 */
type RoutesWithRequiredParams = {
  [K in keyof ParamsByRoute]: AreRouteParamsOptional<K> extends true ? never : K;
}[keyof ParamsByRoute];

/**
 * All routes mapped to their respective param types.
 */
export type RootStackParamList = {
  [K in RoutesWithRequiredParams]: ParamsByRoute[K];
} & {
  [K in Exclude<keyof ParamsByRoute, RoutesWithRequiredParams>]?: ParamsByRoute[K];
} & {
  [K in Exclude<Route, keyof ParamsByRoute>]?: undefined;
};

export type RouteParams<RouteName extends Route> = RootStackParamList[RouteName];

/**
 * Routes with optional params or no params at all.
 */
export type RoutesWithOptionalParams = ExtractOptionalKeys<RootStackParamList>;
