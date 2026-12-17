// @refresh
import { NativeModules, Platform } from 'react-native';

import { runOnUI, type SharedValue } from 'react-native-reanimated';
import { triggerHaptics } from 'react-native-turbo-haptics';

import { trackSwapEvent } from '@/__swaps__/utils/trackSwapEvent';
import { analytics } from '@/analytics';
import { isInsufficientSponsorBalanceError } from '@/features/delegation/utils/sponsoredCalls';
import { supportsDelegatedExecution } from '@/features/delegation/utils/willDelegate';
import { clearCustomGasSettings } from '@/features/gas/hooks/useCustomGas';
import { getGasSettingsBySpeed, getSelectedGas } from '@/features/gas/hooks/useSelectedGas';
import { buildGasParams } from '@/features/gas/utils/parseGas';
import { LedgerSigner } from '@/features/hardware-wallet/utils/LedgerSigner';
import { backendNetworksActions } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { loadWallet } from '@/features/wallet/data/loadWallet';
import { getProvider } from '@/handlers/web3';
import { WrappedAlert as Alert } from '@/helpers/alert';
import { type useAnimatedInterval } from '@/hooks/reanimated/useAnimatedInterval';
import * as i18n from '@/languages';
import { logger, RainbowError } from '@/logger';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { walletExecuteRap } from '@/raps/execute';
import { type RapSwapActionParameters } from '@/raps/references';
import { useConnectedToAnvilStore } from '@/state/connectedToAnvil';
import { getNextNonce } from '@/state/nonces';
import { executeFn, Screens, TimeToSignOperation } from '@/state/performance/performance';
import { getPreparedSponsoredSwap } from '@/state/swaps/sponsoredSwapStore';
import { swapsStore } from '@/state/swaps/swapsStore';

export async function executeEvmSwap({
  type,
  parameters,
  isSwapping,
  quoteFetchingInterval,
  goBackOnSwapSubmit,
}: {
  isSwapping: SharedValue<boolean>;
  quoteFetchingInterval: ReturnType<typeof useAnimatedInterval>;
  goBackOnSwapSubmit?: boolean;
  type: 'swap' | 'crosschainSwap';
  parameters: Omit<RapSwapActionParameters<typeof type>, 'gasParams' | 'gasFeeParamsBySpeed' | 'selectedGasFee'>;
}) {
  try {
    const NotificationManager = Platform.OS === 'ios' ? NativeModules.NotificationManager : null;
    NotificationManager?.postNotification('rapInProgress');

    const provider = getProvider({ chainId: parameters.chainId });
    const connectedToAnvil = useConnectedToAnvilStore.getState().connectedToAnvil;

    const selectedGas = getSelectedGas(parameters.chainId);
    if (!selectedGas) {
      isSwapping.value = false;
      Alert.alert(i18n.t(i18n.l.gas.unable_to_determine_selected_gas));
      return;
    }

    const degenMode = swapsStore.getState().degenMode;
    const preparedSwapPromise = connectedToAnvil ? null : getPreparedSponsoredSwap().catch(() => null);

    const wallet = await executeFn(loadWallet, {
      screen: Screens.SWAPS,
      operation: TimeToSignOperation.KeychainRead,
      metadata: { degenMode },
    })({
      address: parameters.quote.from,
      provider,
      timeTracking: {
        screen: Screens.SWAPS,
        operation: TimeToSignOperation.Authentication,
        metadata: { degenMode },
      },
    });

    if (!wallet) {
      isSwapping.value = false;
      triggerHaptics('notificationError');
      return;
    }

    const gasFeeParamsBySpeed = getGasSettingsBySpeed(parameters.chainId);
    const gasParams = buildGasParams(selectedGas);

    const chainId = connectedToAnvil ? ChainId.anvil : parameters.chainId;
    const nonce = await executeFn(getNextNonce, {
      screen: Screens.SWAPS,
      operation: TimeToSignOperation.GetNonce,
      metadata: { degenMode, chainId },
    })({ address: parameters.quote.from, chainId });

    const canExecuteDelegatedSwap =
      !connectedToAnvil &&
      (await supportsDelegatedExecution({
        address: parameters.quote.from,
        chainId: parameters.chainId,
      }));

    const preparedCalls = canExecuteDelegatedSwap ? await preparedSwapPromise : null;

    const { errorMessage } = await executeFn(walletExecuteRap, {
      screen: Screens.SWAPS,
      operation: TimeToSignOperation.SignTransaction,
      metadata: { degenMode },
    })(
      wallet,
      type,
      {
        ...parameters,
        nonce,
        chainId,
        gasParams,
        gasFeeParamsBySpeed,
        atomic: canExecuteDelegatedSwap,
      },
      { preparedCalls }
    );

    isSwapping.value = false;

    const isHardwareWallet = wallet instanceof LedgerSigner;

    if (errorMessage) {
      runOnUI(() => {
        quoteFetchingInterval.start();
      })();

      trackSwapEvent(analytics.event.swapsFailed, {
        errorMessage,
        isHardwareWallet,
        parameters,
        type,
      });

      if (errorMessage !== 'handled') {
        logger.error(new RainbowError(`[getNonceAndPerformSwap]: Error executing swap: ${errorMessage}`));

        if (isInsufficientSponsorBalanceError(errorMessage)) {
          backendNetworksActions.disableSponsorshipUntilNextFetch(parameters.chainId);
          Alert.alert(i18n.t(i18n.l.swap.error_executing_swap), i18n.t(i18n.l.swap.sponsorship_unavailable));
          return;
        }

        const extractedError = errorMessage.split('[')[0];
        Alert.alert(i18n.t(i18n.l.swap.error_executing_swap), extractedError);
        return;
      }
    }

    const { addRecentSwap, outputAsset } = swapsStore.getState();
    if (outputAsset) addRecentSwap(outputAsset);

    clearCustomGasSettings(chainId);
    NotificationManager?.postNotification('rapCompleted');

    const dismissSheet = () => {
      if (goBackOnSwapSubmit) {
        Navigation.goBack();
        return;
      }

      const navState = Navigation.getState();
      const activeRoute = Navigation.getActiveRoute();
      if (
        navState?.index === 0 ||
        navState?.routes[navState.index - 1].name === Routes.EXPANDED_ASSET_SHEET_V2 ||
        activeRoute?.name === Routes.PAIR_HARDWARE_WALLET_AGAIN_SHEET
      ) {
        Navigation.handleAction(Routes.WALLET_SCREEN);
      } else {
        Navigation.goBack();
      }
    };

    executeFn(dismissSheet, {
      screen: Screens.SWAPS,
      operation: TimeToSignOperation.SheetDismissal,
      isEndOfFlow: true,
      metadata: { degenMode },
    })();

    trackSwapEvent(analytics.event.swapsSubmitted, {
      isHardwareWallet,
      parameters,
      type,
    });
  } catch (error) {
    isSwapping.value = false;
    const message = error instanceof Error ? error.message : 'Generic error while trying to swap';
    logger.error(new RainbowError(`[getNonceAndPerformSwap]: ${message}`, error), {
      data: { error, parameters, type },
    });
  }
}
