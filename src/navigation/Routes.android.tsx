/* eslint-disable react/jsx-props-no-spreading */
import React, { useContext } from 'react';

import { NavigationContainer, type NavigationContainerRef } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';

import { SwapScreen } from '@/__swaps__/screens/Swap/Swap';
import { WalletErrorSheet } from '@/components/wallet-error/WalletErrorSheet';
import { AppIconUnlockSheet } from '@/features/app-icon/screens/AppIconUnlockSheet';
import { BackupSheet } from '@/features/backup/components/BackupSheet';
import { AddCashSheet } from '@/features/cash/screens/add-cash-sheet/AddCashSheet';
import { AddWalletSheet } from '@/features/cash/screens/add-wallet-sheet/AddWalletSheet';
import { CashDepositIntroPanel } from '@/features/cash/screens/cash-deposit-intro-panel/CashDepositIntroPanel';
import { CashDepositSetupScreen } from '@/features/cash/screens/cash-deposit-setup/CashDepositSetupScreen';
import { SetupCancelSheet } from '@/features/cash/screens/cash-deposit-setup/components/SetupCancelSheet';
import { CashSignInScreen } from '@/features/cash/screens/cash-sign-in/CashSignInScreen';
import { PaymentMethodsSheet } from '@/features/cash/screens/payment-methods-sheet/PaymentMethodsSheet';
import { PROFILES } from '@/features/config/constants/experimental';
import { useExperimentalFlag } from '@/features/config/hooks/experimentalHooks';
import { ControlPanel } from '@/features/dapp-browser/screens/ControlPanel';
import { SignTransactionSheet } from '@/features/dapp-request/screens/SignTransactionSheet';
import { LogSheet } from '@/features/debug/screens/LogSheet';
import { WalletDiagnosticsSheet } from '@/features/debug/screens/WalletDiagnosticsSheet';
import { RevokeDelegationPanel } from '@/features/delegation/screens/RevokeDelegationPanel';
import { RegisterENSNavigator } from '@/features/ens/navigation/RegisterENSNavigator';
import { ENSAdditionalRecordsSheet } from '@/features/ens/screens/ENSAdditionalRecordsSheet';
import { ENSConfirmRegisterSheet } from '@/features/ens/screens/ENSConfirmRegisterSheet';
import { SelectENSSheet } from '@/features/ens/screens/SelectENSSheet';
import CustomGasState from '@/features/gas/components/CustomGasState';
import { HardwareWalletTxNavigator } from '@/features/hardware-wallet/navigation/HardwareWalletTxNavigator';
import { PairHardwareWalletNavigator } from '@/features/hardware-wallet/navigation/PairHardwareWalletNavigator';
import { PinAuthenticationScreen } from '@/features/local-auth/screens/PinAuthenticationScreen';
import { NetworkSelector } from '@/features/network/screens/NetworkSelector';
import { NotificationPermissionScreen } from '@/features/notifications/screens/NotificationPermissionScreen';
import { ClosePositionBottomSheet } from '@/features/perps/screens/ClosePositionBottomSheet';
import { CreateTriggerOrderBottomSheet } from '@/features/perps/screens/CreateTriggerOrderBottomSheet';
import { PerpsDetailScreen } from '@/features/perps/screens/perp-detail-screen/PerpDetailScreen';
import { PerpsAboutSheet } from '@/features/perps/screens/perps-about-sheet/PerpsAboutSheet';
import { PerpsAddToPositionSheet } from '@/features/perps/screens/perps-add-to-position-sheet/PerpsAddToPositionSheet';
import { PerpsDepositScreen } from '@/features/perps/screens/perps-deposit-withdraw-screen/PerpsDepositScreen';
import { PerpsWithdrawalScreen } from '@/features/perps/screens/perps-deposit-withdraw-screen/PerpsWithdrawalScreen';
import { PerpsExplainSheet } from '@/features/perps/screens/perps-explain-sheet/PerpsExplainSheet';
import { PerpsTradeDetailsSheet } from '@/features/perps/screens/perps-trade-details-sheet/PerpsTradeDetailsSheet';
import { PerpsTradeHistoryScreen } from '@/features/perps/screens/perps-trade-history/PerpsTradeHistoryScreen';
import { PerpsNavigator } from '@/features/perps/screens/PerpsNavigator';
import { PolymarketDepositScreen } from '@/features/polymarket/funding/screens/PolymarketDepositScreen';
import { PolymarketWithdrawalScreen } from '@/features/polymarket/funding/screens/PolymarketWithdrawalScreen';
import { PolymarketAccountScreen } from '@/features/polymarket/screens/polymarket-account-screen/PolymarketAccountScreen';
import { PolymarketEventScreen } from '@/features/polymarket/screens/polymarket-event-screen/PolymarketEventScreen';
import { PolymarketExplainSheet } from '@/features/polymarket/screens/polymarket-learn-sheet/PolymarketExplainSheet';
import { PolymarketMarketDescriptionSheet } from '@/features/polymarket/screens/polymarket-market-description-sheet/PolymarketMarketDescriptionSheet';
import { PolymarketMarketSheet } from '@/features/polymarket/screens/polymarket-market-sheet/PolymarketMarketSheet';
import { PolymarketNavigator } from '@/features/polymarket/screens/polymarket-navigator/PolymarketNavigator';
import { PolymarketNewPositionSheet } from '@/features/polymarket/screens/polymarket-new-position-sheet/PolymarketNewPositionSheet';
import { PolymarketRedeemPositionSheet } from '@/features/polymarket/screens/polymarket-redeem-position-sheet/PolymarketRedeemPositionSheet';
import { PolymarketSellPositionSheet } from '@/features/polymarket/screens/polymarket-sell-position-sheet/PolymarketSellPositionSheet';
import { PositionSheet } from '@/features/positions/screens/PositionSheet';
import { RnbwAirdropScreen } from '@/features/rnbw-airdrop/screens/rnbw-airdrop-screen/RnbwAirdropScreen';
import { RnbwMembershipTiersSheet } from '@/features/rnbw-membership/screens/rnbw-membership-tiers-sheet/RnbwMembershipTiersSheet';
import { RnbwRewardsClaimSheet } from '@/features/rnbw-rewards/screens/rnbw-rewards-claim-sheet/RnbwRewardsClaimSheet';
import { RnbwRewardsEstimateSheet } from '@/features/rnbw-rewards/screens/rnbw-rewards-estimate-sheet/RnbwRewardsEstimateSheet';
import { RnbwStakingLearnScreen } from '@/features/rnbw-staking/screens/rnbw-staking-learn-screen/RnbwStakingLearnScreen';
import { RnbwStakingScreen } from '@/features/rnbw-staking/screens/rnbw-staking-screen/RnbwStakingScreen';
import { RnbwUnstakeSheet } from '@/features/rnbw-staking/screens/rnbw-unstake-sheet/RnbwUnstakeSheet';
import { EnableSolanaSheet } from '@/features/solana/ui/EnableSolanaSheet';
import { useShowSportsTab } from '@/features/sports/ui/useShowSportsTab';
import { SpotPnlExcludedTokensSheet } from '@/features/spot-pnl/ui/SpotPnlExcludedTokensSheet';
import { SpotPnlSheet } from '@/features/spot-pnl/ui/SpotPnlSheet';
import { SendConfirmationSheet } from '@/features/transfer/screens/SendConfirmationSheet';
import { SendSheet } from '@/features/transfer/screens/SendSheet';
import { UnderlyingAssetSheet } from '@/features/underlying-asset/ui/UnderlyingAssetSheet';
import ConnectedDappsSheet from '@/features/wallet-connect/screens/ConnectedDappsSheet';
import walletBackupStepTypes from '@/helpers/walletBackupStepTypes';
import { Portal as CMPortal } from '@/react-native-cool-modals/Portal';
import { ActivitySheetScreen } from '@/screens/ActivitySheetScreen';
import { AirdropsSheet } from '@/screens/Airdrops/AirdropsSheet';
import { ClaimAirdropSheet } from '@/screens/Airdrops/ClaimAirdropSheet';
import { ClaimClaimablePanel } from '@/screens/claimables/ClaimPanel';
import { AssetTypeInfoSheet } from '@/screens/expandedAssetSheet/AssetTypeInfoSheet';
import { ExpandedAssetSheet as ExpandedAssetSheetV2 } from '@/screens/expandedAssetSheet/ExpandedAssetSheet';
import { LearnWebViewScreen } from '@/screens/LearnWebViewScreen';
import { Portal } from '@/screens/Portal';
import { QRScannerScreen } from '@/screens/QRScannerScreen';
import { RewardsSheet } from '@/screens/rewards/RewardsSheet';
import { ShowSecretView } from '@/screens/SettingsSheet/components/Backups/ShowSecretView';
import { SettingsSheet } from '@/screens/SettingsSheet/SettingsSheet';
import { TokenLauncherScreen } from '@/screens/token-launcher/TokenLauncherScreen';
import { TransactionDetails } from '@/screens/transaction-details/TransactionDetails';

import AvatarBuilder from '../screens/AvatarBuilder';
import { ChangeWalletSheet } from '../screens/change-wallet/ChangeWalletSheet';
import { ExpandedAssetSheet } from '../screens/ExpandedAssetSheet';
import ExplainSheet from '../screens/ExplainSheet';
import ExternalLinkWarningSheet from '../screens/ExternalLinkWarningSheet';
import { FiatOnRampSheet } from '../screens/FiatOnRamp';
import ModalScreen from '../screens/ModalScreen';
import { ProfileSheet } from '../screens/ProfileSheet';
import ReceiveModal from '../screens/ReceiveModal';
import { RestoreSheet } from '../screens/RestoreSheet';
import { SelectUniqueTokenSheet } from '../screens/SelectUniqueTokenSheet';
import { SpeedUpAndCancelSheet } from '../screens/SpeedUpAndCancelSheet';
import { WalletConnectApprovalSheet } from '../screens/WalletConnectApprovalSheet';
import WalletConnectRedirectSheet from '../screens/WalletConnectRedirectSheet';
import { WelcomeScreen } from '../screens/WelcomeScreen/WelcomeScreen';
import { AddWalletNavigator } from './AddWalletNavigator';
import { createBottomSheetNavigator } from './bottom-sheet/createBottomSheetNavigator';
import {
  backupSheetSizes,
  closeKeyboardOnClose,
  defaultScreenStackOptions,
  learnWebViewScreenConfig,
  stackNavigationConfig,
} from './config';
import {
  addWalletNavigatorPreset,
  androidRecievePreset,
  appIconUnlockSheetPreset,
  bottomSheetPreset,
  cashDepositSetupSheetPreset,
  emojiPreset,
  exchangePreset,
  expandedPreset,
  expandedPresetWithSmallGestureResponseDistance,
  hardwareWalletTxNavigatorPreset,
  sheetPreset,
  speedUpAndCancelStyleInterpolator,
  swapSheetPreset,
  tokenLauncherSheetPreset,
  walletconnectBottomSheetPreset,
  wcPromptPreset,
} from './effects';
import { InitialRouteContext } from './initialRoute';
import { onNavigationStateChange } from './onNavigationStateChange';
import Routes from './routesNames';
import { SwipeNavigator } from './SwipeNavigator';
import { type RootStackParamList } from './types';

const Stack = createStackNavigator();
const AuthStack = createStackNavigator();
const BSStack = createBottomSheetNavigator();

function MainNavigator() {
  const initialRoute = useContext(InitialRouteContext);
  return (
    <Stack.Navigator initialRouteName={initialRoute} {...stackNavigationConfig} screenOptions={defaultScreenStackOptions}>
      <Stack.Screen component={SwipeNavigator} name={Routes.SWIPE_LAYOUT} options={expandedPreset} />
      <Stack.Screen component={AvatarBuilder} name={Routes.AVATAR_BUILDER} options={emojiPreset} />
      <Stack.Screen component={ConnectedDappsSheet} name={Routes.CONNECTED_DAPPS} options={expandedPreset} />
      <Stack.Screen component={Portal} name={Routes.PORTAL} options={expandedPreset} />
      <Stack.Screen component={PositionSheet} name={Routes.POSITION_SHEET} options={expandedPreset} />
      <Stack.Screen
        component={SpeedUpAndCancelSheet}
        name={Routes.SPEED_UP_AND_CANCEL_SHEET}
        options={{
          ...exchangePreset,
          cardStyleInterpolator: speedUpAndCancelStyleInterpolator,
        }}
      />
      <Stack.Screen component={ReceiveModal} name={Routes.RECEIVE_MODAL} options={androidRecievePreset} />

      <Stack.Screen component={WalletConnectRedirectSheet} name={Routes.WALLET_CONNECT_REDIRECT_SHEET} options={wcPromptPreset} />
      <Stack.Screen component={RestoreSheet} name={Routes.RESTORE_SHEET} options={bottomSheetPreset} />
      <Stack.Screen component={WelcomeScreen} name={Routes.WELCOME_SCREEN} options={{ animationEnabled: false, gestureEnabled: false }} />
      <Stack.Screen component={ShowSecretView} name="ShowSecretView" options={bottomSheetPreset} />
      <Stack.Screen component={WalletConnectApprovalSheet} name={Routes.WALLET_CONNECT_APPROVAL_SHEET} options={bottomSheetPreset} />
    </Stack.Navigator>
  );
}

function BSNavigator() {
  const profilesEnabled = useExperimentalFlag(PROFILES);
  const showSportsTab = useShowSportsTab();

  return (
    <BSStack.Navigator>
      <BSStack.Screen component={MainNavigator} name={Routes.MAIN_NAVIGATOR_WRAPPER} />
      <BSStack.Screen
        component={NotificationPermissionScreen}
        name={Routes.NOTIFICATION_PERMISSION_SCREEN}
        options={{
          ...bottomSheetPreset,
          backdropOpacity: 1,
          backdropPressBehavior: 'none',
          enableContentPanningGesture: false,
          enableHandlePanningGesture: false,
          enablePanDownToClose: false,
          screenContainerHeight: '100%',
        }}
      />
      <BSStack.Screen component={LearnWebViewScreen} name={Routes.LEARN_WEB_VIEW_SCREEN} {...learnWebViewScreenConfig} />
      <BSStack.Screen component={ExpandedAssetSheet} name={Routes.EXPANDED_ASSET_SHEET} />
      <BSStack.Screen component={QRScannerScreen} name={Routes.QR_SCANNER_SCREEN} />
      <BSStack.Screen component={AddWalletNavigator} name={Routes.ADD_WALLET_NAVIGATOR} options={addWalletNavigatorPreset} />
      <BSStack.Screen
        component={PairHardwareWalletNavigator}
        name={Routes.PAIR_HARDWARE_WALLET_NAVIGATOR}
        options={{
          backdropOpacity: 1,
        }}
      />
      <BSStack.Screen
        component={HardwareWalletTxNavigator}
        name={Routes.HARDWARE_WALLET_TX_NAVIGATOR}
        options={hardwareWalletTxNavigatorPreset}
      />
      {showSportsTab && (
        <BSStack.Screen
          component={ActivitySheetScreen}
          name={Routes.PROFILE_SCREEN}
          options={{
            ...bottomSheetPreset,
            snapPoints: ['88%'],
          }}
        />
      )}
      {profilesEnabled && (
        <>
          <BSStack.Screen component={ENSConfirmRegisterSheet} name={Routes.ENS_CONFIRM_REGISTER_SHEET} />
          <BSStack.Screen component={RegisterENSNavigator} name={Routes.REGISTER_ENS_NAVIGATOR} />
          <BSStack.Screen component={ENSAdditionalRecordsSheet} name={Routes.ENS_ADDITIONAL_RECORDS_SHEET} />
          <BSStack.Screen component={SelectENSSheet} name={Routes.SELECT_ENS_SHEET} />
          <BSStack.Screen component={ProfileSheet} name={Routes.PROFILE_SHEET} />
          <BSStack.Screen component={ProfileSheet} name={Routes.PROFILE_PREVIEW_SHEET} />
          <BSStack.Screen
            component={SelectUniqueTokenSheet}
            name={Routes.SELECT_UNIQUE_TOKEN_SHEET}
            options={{ ...bottomSheetPreset, screenContainerHeight: '95%' }}
          />
          <BSStack.Screen component={SpeedUpAndCancelSheet} name={Routes.SPEED_UP_AND_CANCEL_BOTTOM_SHEET} />
        </>
      )}
      <BSStack.Screen component={ExplainSheet} name={Routes.EXPLAIN_SHEET} options={bottomSheetPreset} />
      <BSStack.Screen component={ExternalLinkWarningSheet} name={Routes.EXTERNAL_LINK_WARNING_SHEET} options={bottomSheetPreset} />
      <BSStack.Screen component={ModalScreen} {...closeKeyboardOnClose} name={Routes.MODAL_SCREEN} />
      <BSStack.Screen component={SendConfirmationSheet} name={Routes.SEND_CONFIRMATION_SHEET} options={sheetPreset} />
      <BSStack.Screen
        component={CustomGasState}
        name={Routes.CUSTOM_GAS_SHEET}
        options={{
          backdropOpacity: 1,
        }}
      />
      <BSStack.Screen
        component={BackupSheet}
        name={Routes.BACKUP_SHEET}
        options={route => {
          const { params: { step } = {} as any } = route.route;

          let heightForStep = backupSheetSizes.short;
          if (step === walletBackupStepTypes.create_cloud_backup || step === walletBackupStepTypes.restore_from_backup) {
            heightForStep = backupSheetSizes.long;
          } else if (step === walletBackupStepTypes.backup_prompt) {
            heightForStep = backupSheetSizes.medium;
          }

          return { ...bottomSheetPreset, screenContainerHeight: heightForStep };
        }}
      />
      <BSStack.Screen component={WalletDiagnosticsSheet} name={Routes.DIAGNOSTICS_SHEET} options={{ ...bottomSheetPreset }} />
      <BSStack.Screen component={SettingsSheet} name={Routes.SETTINGS_SHEET} options={bottomSheetPreset} />
      <BSStack.Screen
        name={Routes.TRANSACTION_DETAILS}
        component={TransactionDetails}
        // @ts-ignore
        options={{ ...bottomSheetPreset, scrollEnabled: false }}
      />
      <BSStack.Screen name={Routes.OP_REWARDS_SHEET} component={RewardsSheet} options={{ ...bottomSheetPreset }} />
      <BSStack.Screen component={SignTransactionSheet} name={Routes.CONFIRM_REQUEST} options={walletconnectBottomSheetPreset} />
      <BSStack.Screen component={AppIconUnlockSheet} name={Routes.APP_ICON_UNLOCK_SHEET} options={appIconUnlockSheetPreset} />
      <BSStack.Screen component={ControlPanel} name={Routes.DAPP_BROWSER_CONTROL_PANEL} />
      <BSStack.Screen component={NetworkSelector} name={Routes.NETWORK_SELECTOR} />
      <BSStack.Screen component={ClaimClaimablePanel} name={Routes.CLAIM_CLAIMABLE_PANEL} />
      <BSStack.Screen component={RevokeDelegationPanel} name={Routes.REVOKE_DELEGATION_PANEL} />
      <BSStack.Screen component={EnableSolanaSheet} name={Routes.ENABLE_SOLANA_SHEET} />
      <BSStack.Screen component={ChangeWalletSheet} name={Routes.CHANGE_WALLET_SHEET} options={{ ...bottomSheetPreset }} />
      <BSStack.Screen component={SwapScreen} name={Routes.SWAP} options={swapSheetPreset} />
      <BSStack.Screen component={PerpsDepositScreen} name={Routes.PERPS_DEPOSIT_SCREEN} {...swapSheetPreset} />
      <BSStack.Screen component={PolymarketDepositScreen} name={Routes.POLYMARKET_DEPOSIT_SCREEN} {...swapSheetPreset} />
      <BSStack.Screen component={PerpsWithdrawalScreen} name={Routes.PERPS_WITHDRAWAL_SCREEN} {...swapSheetPreset} />
      <BSStack.Screen component={PolymarketWithdrawalScreen} name={Routes.POLYMARKET_WITHDRAWAL_SCREEN} {...swapSheetPreset} />
      <BSStack.Screen component={SendSheet} name={Routes.SEND_SHEET_NAVIGATOR} options={expandedPresetWithSmallGestureResponseDistance} />
      <BSStack.Screen component={FiatOnRampSheet} name={Routes.FIAT_ON_RAMP_SHEET} options={{ backdropOpacity: 1 }} />
      <BSStack.Screen component={ExpandedAssetSheetV2} name={Routes.EXPANDED_ASSET_SHEET_V2} />
      <BSStack.Screen component={PerpsDetailScreen} name={Routes.PERPS_DETAIL_SCREEN} />
      <BSStack.Screen component={AirdropsSheet} name={Routes.AIRDROPS_SHEET} />
      <BSStack.Screen component={ClaimAirdropSheet} name={Routes.CLAIM_AIRDROP_SHEET} />
      <BSStack.Screen component={LogSheet} name={Routes.LOG_SHEET} />
      <BSStack.Screen component={TokenLauncherScreen} name={Routes.TOKEN_LAUNCHER_SCREEN} options={tokenLauncherSheetPreset} />
      <BSStack.Screen component={PerpsNavigator} name={Routes.PERPS_NAVIGATOR} />
      <BSStack.Screen component={PerpsTradeHistoryScreen} name={Routes.PERPS_TRADE_HISTORY_SCREEN} />
      <BSStack.Screen component={CreateTriggerOrderBottomSheet} name={Routes.CREATE_TRIGGER_ORDER_BOTTOM_SHEET} />
      <BSStack.Screen component={ClosePositionBottomSheet} name={Routes.CLOSE_POSITION_BOTTOM_SHEET} />
      <BSStack.Screen component={PerpsExplainSheet} name={Routes.PERPS_EXPLAIN_SHEET} />
      <BSStack.Screen component={PerpsAddToPositionSheet} name={Routes.PERPS_ADD_TO_POSITION_SHEET} />
      <BSStack.Screen component={PerpsAboutSheet} name={Routes.PERPS_ABOUT_SHEET} />
      <BSStack.Screen component={CashDepositIntroPanel} name={Routes.CASH_DEPOSIT_INTRO_PANEL} />
      <BSStack.Screen component={CashDepositSetupScreen} name={Routes.CASH_DEPOSIT_SETUP_SCREEN} options={cashDepositSetupSheetPreset} />
      <BSStack.Screen component={SetupCancelSheet} name={Routes.CASH_SETUP_CANCEL_SHEET} />
      <BSStack.Screen component={CashSignInScreen} name={Routes.CASH_SIGN_IN_SCREEN} options={cashDepositSetupSheetPreset} />
      <BSStack.Screen component={AddCashSheet} name={Routes.ADD_CASH_SHEET} options={{ ...swapSheetPreset, backdropOpacity: 0.7 }} />
      <BSStack.Screen component={AddWalletSheet} name={Routes.CASH_ADD_WALLET_SHEET} />
      <BSStack.Screen component={PaymentMethodsSheet} name={Routes.CASH_PAYMENT_METHODS_SHEET} />
      <BSStack.Screen component={PerpsTradeDetailsSheet} name={Routes.PERPS_TRADE_DETAILS_SHEET} />
      <BSStack.Screen component={PolymarketEventScreen} name={Routes.POLYMARKET_EVENT_SCREEN} />
      <BSStack.Screen component={PolymarketRedeemPositionSheet} name={Routes.POLYMARKET_MANAGE_POSITION_SHEET} />
      <BSStack.Screen component={PolymarketMarketSheet} name={Routes.POLYMARKET_MARKET_SHEET} />
      <BSStack.Screen component={PolymarketMarketDescriptionSheet} name={Routes.POLYMARKET_MARKET_DESCRIPTION_SHEET} />
      <BSStack.Screen component={PolymarketNewPositionSheet} name={Routes.POLYMARKET_NEW_POSITION_SHEET} />
      <BSStack.Screen component={PolymarketAccountScreen} name={Routes.POLYMARKET_ACCOUNT_SCREEN} />
      <BSStack.Screen component={PolymarketNavigator} name={Routes.POLYMARKET_NAVIGATOR} />
      <BSStack.Screen component={PolymarketExplainSheet} name={Routes.POLYMARKET_EXPLAIN_SHEET} />
      <BSStack.Screen component={PolymarketSellPositionSheet} name={Routes.POLYMARKET_SELL_POSITION_SHEET} />
      <BSStack.Screen component={RnbwAirdropScreen} name={Routes.RNBW_AIRDROP_SCREEN} />
      <BSStack.Screen component={RnbwRewardsClaimSheet} name={Routes.RNBW_REWARDS_CLAIM_SHEET} />
      <BSStack.Screen component={RnbwRewardsEstimateSheet} name={Routes.RNBW_REWARDS_ESTIMATE_SHEET} />
      <BSStack.Screen component={RnbwStakingLearnScreen} name={Routes.RNBW_STAKING_LEARN_SCREEN} />
      <BSStack.Screen component={RnbwStakingScreen} name={Routes.RNBW_STAKING_SCREEN} />
      <BSStack.Screen component={RnbwUnstakeSheet} name={Routes.RNBW_UNSTAKE_SHEET} />
      <BSStack.Screen component={WalletErrorSheet} name={Routes.WALLET_ERROR_SHEET} />
      <BSStack.Screen component={RnbwMembershipTiersSheet} name={Routes.RNBW_MEMBERSHIP_TIERS_SHEET} />
      <BSStack.Screen component={SpotPnlSheet} name={Routes.SPOT_PNL_SHEET} />
      <BSStack.Screen component={SpotPnlExcludedTokensSheet} name={Routes.SPOT_PNL_EXCLUDED_TOKENS_SHEET} />
      <BSStack.Screen component={AssetTypeInfoSheet} name={Routes.ASSET_TYPE_INFO_SHEET} />
      <BSStack.Screen component={UnderlyingAssetSheet} name={Routes.UNDERLYING_ASSET_SHEET} />
    </BSStack.Navigator>
  );
}

function AuthNavigator() {
  return (
    <AuthStack.Navigator
      {...stackNavigationConfig}
      initialRouteName={Routes.MAIN_NATIVE_BOTTOM_SHEET_NAVIGATOR}
      screenOptions={defaultScreenStackOptions}
    >
      <AuthStack.Screen component={BSNavigator} name={Routes.MAIN_NATIVE_BOTTOM_SHEET_NAVIGATOR} />
      <AuthStack.Screen
        component={PinAuthenticationScreen}
        name={Routes.PIN_AUTHENTICATION_SCREEN}
        options={{ ...sheetPreset, gestureEnabled: false }}
      />
    </AuthStack.Navigator>
  );
}

const AppContainerWithAnalytics = React.forwardRef<NavigationContainerRef<RootStackParamList>, { onReady: () => void }>((props, ref) => (
  <NavigationContainer onReady={props.onReady} onStateChange={onNavigationStateChange} ref={ref}>
    <AuthNavigator />

    {/* NOTE: Internally, these use some navigational checks */}
    <CMPortal />
  </NavigationContainer>
));

AppContainerWithAnalytics.displayName = 'AppContainerWithAnalytics';

export default React.memo(AppContainerWithAnalytics);
