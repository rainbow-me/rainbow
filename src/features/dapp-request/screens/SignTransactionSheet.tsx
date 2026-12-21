import React, { useCallback, useMemo } from 'react';
import { Image, InteractionManager, PixelRatio, Platform, ScrollView } from 'react-native';

import { type Transaction } from '@ethersproject/transactions';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { dequal } from 'dequal';
import { toChecksumAddress } from 'ethereumjs-util';
import { uniqueId } from 'lodash';
import { PanGestureHandler } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { isAddress } from 'viem';

import { analytics } from '@/analytics';
import { ContactAvatar } from '@/components/contacts';
import ImageAvatar from '@/components/contacts/ImageAvatar';
import { SheetActionButton } from '@/components/sheet';
import { SCREEN_BOTTOM_INSET, SCREEN_FOR_REQUEST_SOURCE } from '@/components/Transactions/constants';
import { VerifiedBadge } from '@/components/Transactions/TransactionIcons';
import { Bleed, Box, Columns, globalColors, Inline, Inset, Stack, Text, useBackgroundColor, useForegroundColor } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { getUniqueId } from '@/entities/assetId';
import { TransactionStatus, type NewTransaction } from '@/entities/transactions';
import { abbreviateAddress } from '@/features/address/core/formatAddress';
import { useTransactionReverted } from '@/features/dapp-request/ui/signingPreviewQueries';
import { SigningQueryProvider } from '@/features/dapp-request/ui/SigningQueryProvider';
import { useSigningBalance } from '@/features/dapp-request/ui/useSigningBalance';
import { useSigningDapp } from '@/features/dapp-request/ui/useSigningDapp';
import { GasSpeedButton } from '@/features/gas/components/GasSpeedButton';
import { useCalculateGasLimit } from '@/features/gas/hooks/useCalculateGasLimit';
import useGas from '@/features/gas/hooks/useGas';
import { ChainImage } from '@/features/network/components/ChainImage';
import { backendNetworksActions } from '@/features/network/stores/backendNetworksStore';
import { type ChainId, type Network } from '@/features/network/types/backendNetworks';
import { loadWallet } from '@/features/wallet/data/loadWallet';
import { maybeSignUri } from '@/handlers/imgix';
import { getProvider } from '@/handlers/web3';
import { buildTransaction } from '@/helpers/buildTransaction';
import { delay } from '@/helpers/utilities';
import * as i18n from '@/languages';
import { logger, RainbowError } from '@/logger';
import { sendTransaction, signPersonalMessage, signTransaction, signTypedDataMessage } from '@/model/wallet';
import { useNavigation } from '@/navigation/Navigation';
import type Routes from '@/navigation/routesNames';
import { type RootStackParamList } from '@/navigation/types';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { addNewTransaction } from '@/state/pendingTransactions/addNewTransaction';
import { executeFn, TimeToSignOperation } from '@/state/performance/performance';
import { switchWallet } from '@/state/wallets/switchWallet';
import { useWalletsStore } from '@/state/wallets/walletsStore';
import { useTheme } from '@/theme/ThemeContext';
import { isRecordLike } from '@/types/guards';
import { deviceUtils } from '@/utils/deviceUtils';
import ethereumUtils from '@/utils/ethereumUtils';

import { SigningRequestCards } from '../components/SigningRequestCards';
import { useConfirmTransaction } from '../hooks/useConfirmTransaction';
import { useTransactionSubmission } from '../hooks/useSubmitTransaction';
import { useTransactionSetup } from '../hooks/useTransactionSetup';
import { RequestSource, type RequestData } from '../types';
import { isMessageMethod, PERSONAL_SIGN, SEND_TRANSACTION } from '../utils/requestMethods';
import { getDisplayMessage, getSigningMessage, getTransferRecipient, isValidSigningRequest } from '../utils/requestPayload';

type SignTransactionSheetParams = {
  transactionDetails: RequestData;
  onSuccess: (hash: string) => void;
  onCancel: (error?: Error) => void;
  onCloseScreen: (canceled: boolean) => void;
  chainId: ChainId;
  address: string;
  source: RequestSource;
};

export type SignTransactionSheetRouteProp = RouteProp<{ SignTransactionSheet: SignTransactionSheetParams }, 'SignTransactionSheet'>;

export function SignTransactionSheet() {
  return (
    <SigningQueryProvider>
      <SigningRequest />
    </SigningQueryProvider>
  );
}

function SigningRequest() {
  const { goBack } = useNavigation();
  const { colors, isDarkMode } = useTheme();
  const currency = userAssetsStoreManager(state => state.currency);

  const { params } = useRoute<RouteProp<RootStackParamList, typeof Routes.CONFIRM_REQUEST>>();
  const {
    transactionDetails,
    onSuccess: onSuccessCallback,
    onCancel: onCancelCallback,
    onCloseScreen: onCloseScreenCallback,
    chainId,
    address: specifiedAddress,
    // for request type specific handling
    source,
  } = params;

  const signingDapp = useSigningDapp(source, transactionDetails.dappUrl);
  const selectSigningAccount = useCallback(
    (state: ReturnType<typeof useWalletsStore.getState>) => {
      const address = specifiedAddress ?? state.accountAddress;
      const profile = isAddress(address, { strict: false }) ? state.getAccountProfileInfo(address) : undefined;

      return { ...profile, address, isHardwareWallet: !!state.getWalletWithAccount(address)?.deviceId };
    },
    [specifiedAddress]
  );
  const accountInfo = useWalletsStore(selectSigningAccount, dequal);
  const addressToUse = accountInfo.address;

  const isMessageRequest = isMessageMethod(transactionDetails.payload.method);
  const provider = getProvider({ chainId });
  const nativeAsset = backendNetworksActions.getNativeAsset(chainId);

  const label = useForegroundColor('label');
  const surfacePrimary = useBackgroundColor('surfacePrimary');

  const formattedDappUrl = useMemo(() => {
    try {
      const { hostname } = new URL(transactionDetails?.dappUrl);
      return hostname;
    } catch {
      return transactionDetails?.dappUrl;
    }
  }, [transactionDetails]);

  const message = useMemo(() => {
    const { method, params } = transactionDetails.payload;
    return isMessageRequest ? getSigningMessage(method, params, addressToUse) : undefined;
  }, [addressToUse, isMessageRequest, transactionDetails.payload]);

  const req = useMemo(() => {
    if (isMessageRequest) return undefined;
    const tx = transactionDetails.payload.params?.[0];
    return { ...tx, gasLimit: tx?.gasLimit || tx?.gas, data: tx?.data || '0x' };
  }, [isMessageRequest, transactionDetails.payload]);

  const {
    chainId: gasChainId,
    gasLimit,
    isValidGas,
    startPollingGasFees,
    stopPollingGasFees,
    updateTxFee,
    selectedGasFee,
    gasFeeParamsBySpeed,
  } = useGas({
    enableTracking: true,
  });

  useTransactionSetup({
    chainId,
    startPollingGasFees,
    stopPollingGasFees,
    isMessageRequest,
    source,
  });

  // Navigation can reuse this sheet for a new request, even an identical transaction.
  const simulationRequest = useMemo(() => {
    const preview = { previewId: uniqueId('signing:'), address: addressToUse, chainId, rpcUrl: provider.connection.url };

    if (isMessageRequest) {
      const method = transactionDetails.payload.method;
      return { ...preview, method, message: getDisplayMessage(method, message ?? '') };
    }

    const raw: unknown = transactionDetails.payload.params?.[0];
    const transaction = isRecordLike(raw) && !Array.isArray(raw) ? raw : undefined;
    return { ...preview, transaction, nativeAsset };
  }, [addressToUse, chainId, isMessageRequest, message, nativeAsset, provider.connection.url, transactionDetails]);

  const transactionReverted = useTransactionReverted(simulationRequest.previewId, currency);

  const { asset: nativeAssetBalance, sufficient: isBalanceEnough } = useSigningBalance({
    previewId: simulationRequest.previewId,
    address: addressToUse,
    chainId,
    isMessage: isMessageRequest,
    fee: gasChainId === chainId ? selectedGasFee.gasFee : undefined,
    value: req?.value,
  });

  useCalculateGasLimit({
    isMessageRequest,
    gasFeeParamsBySpeed,
    provider,
    req,
    updateTxFee,
    chainId,
  });

  const closeScreen = useCallback(
    (canceled: boolean) =>
      executeFn(
        () => {
          // we need to close the hw navigator too
          if (accountInfo.isHardwareWallet) {
            delay(300);
            goBack();
          }
          goBack();
          if (!isMessageRequest) {
            stopPollingGasFees();
          }

          onCloseScreenCallback?.(canceled);
        },
        {
          screen: SCREEN_FOR_REQUEST_SOURCE[source],
          operation: TimeToSignOperation.SheetDismissal,
          isEndOfFlow: true,
        }
      )(),
    [accountInfo.isHardwareWallet, goBack, isMessageRequest, onCloseScreenCallback, source, stopPollingGasFees]
  );

  const onCancel = useCallback(
    async (error?: Error) => {
      try {
        setTimeout(async () => {
          onCancelCallback?.(error);
          const rejectionType = transactionDetails?.payload?.method === SEND_TRANSACTION ? 'transaction' : 'signature';

          analytics.track(analytics.event.txRequestReject, {
            source,
            requestType: rejectionType,
            isHardwareWallet: accountInfo.isHardwareWallet,
          });

          closeScreen(true);
        }, 300);
      } catch (error) {
        logger.error(new RainbowError('[SignTransactionSheet]: error while handling cancel request'), { error });
        closeScreen(true);
      }
    },
    [accountInfo.isHardwareWallet, closeScreen, onCancelCallback, source, transactionDetails?.payload?.method]
  );

  const handleConfirmTransaction = useCallback(async () => {
    const sendInsteadOfSign = transactionDetails.payload.method === SEND_TRANSACTION;

    let transaction: Awaited<ReturnType<typeof buildTransaction>>;
    try {
      transaction = await buildTransaction({
        address: accountInfo.address,
        chainId,
        params: req,
        selectedGasFee,
        provider,
      });
    } catch (e) {
      logger.error(new RainbowError(`[SignTransactionSheet]: Error while building transaction`));
      // Answer the dapp instead of leaving the request pending; hardware wallets keep the sheet open to retry.
      if (!accountInfo.isHardwareWallet) await onCancel(e instanceof Error ? e : undefined);
      return;
    }

    logger.debug(`[SignTransactionSheet]: ${transactionDetails.payload.method} payload`, {
      txPayload: req,
      transaction,
    });

    let response = null;
    try {
      const existingWallet = await executeFn(loadWallet, {
        screen: SCREEN_FOR_REQUEST_SOURCE[source],
        operation: TimeToSignOperation.KeychainRead,
      })({
        address: toChecksumAddress(accountInfo.address),
        provider,
        timeTracking: {
          screen: SCREEN_FOR_REQUEST_SOURCE[source],
          operation: TimeToSignOperation.Authentication,
        },
      });
      if (!existingWallet) {
        return;
      }
      if (sendInsteadOfSign) {
        response = await executeFn(sendTransaction, {
          screen: SCREEN_FOR_REQUEST_SOURCE[source],
          operation: TimeToSignOperation.BroadcastTransaction,
        })({
          existingWallet,
          provider,
          transaction,
        });
      } else {
        response = await executeFn(signTransaction, {
          screen: SCREEN_FOR_REQUEST_SOURCE[source],
          operation: TimeToSignOperation.SignTransaction,
        })({
          existingWallet,
          provider,
          transaction,
        });
      }
    } catch (e) {
      logger.error(new RainbowError(`[SignTransactionSheet]: Error while ${sendInsteadOfSign ? 'sending' : 'signing'} transaction`));
    }
    const chainsName = backendNetworksActions.getChainsName();

    if (response?.result) {
      const signResult = response.result as string;
      const sendResult = response.result as Transaction;
      let txSavedInCurrentWallet = false;

      let txDetails: NewTransaction;
      if (sendInsteadOfSign && sendResult?.hash) {
        const recipient = getTransferRecipient(sendResult.data);
        const asset =
          recipient && sendResult.to
            ? ethereumUtils.getAccountAsset(getUniqueId(sendResult.to, chainId), accountInfo.address)
            : nativeAssetBalance;
        txDetails = {
          status: TransactionStatus.pending,
          chainId,
          asset,
          contract: {
            name: transactionDetails.dappName,
            iconUrl: transactionDetails.imageUrl,
          },
          data: sendResult.data,
          from: sendResult.from ?? accountInfo.address,
          gasLimit: transaction.gasLimit || gasLimit,
          hash: sendResult.hash,
          network: chainsName[chainId] as Network,
          nonce: sendResult.nonce,
          to: recipient ?? sendResult.to ?? null,
          txTo: sendResult.to ?? null,
          value: sendResult.value.toString(),
          type: 'contract_interaction',
          gasPrice: transaction.gasPrice,
          maxFeePerGas: transaction.maxFeePerGas,
          maxPriorityFeePerGas: transaction.maxPriorityFeePerGas,
        };

        if (accountInfo.address?.toLowerCase() === txDetails.from?.toLowerCase()) {
          addNewTransaction({
            transaction: txDetails,
            chainId,
            address: accountInfo.address,
          });
          txSavedInCurrentWallet = true;
        }
      }
      analytics.track(analytics.event.txRequestApprove, {
        source,
        requestType: 'transaction',
        dappName: transactionDetails.dappName,
        dappUrl: transactionDetails.dappUrl,
        isHardwareWallet: accountInfo.isHardwareWallet,
        network: chainsName[chainId] as Network,
      });

      if (!sendInsteadOfSign) {
        onSuccessCallback?.(signResult);
      } else {
        if (sendResult?.hash) {
          onSuccessCallback?.(sendResult.hash);
        }
      }

      closeScreen(false);
      // When the tx is sent from a different wallet,
      // we need to switch to that wallet before saving the tx
      InteractionManager.runAfterInteractions(async () => {
        if (!txSavedInCurrentWallet && !!txDetails) {
          if (txDetails?.from) {
            await switchWallet(txDetails?.from);
          }

          addNewTransaction({
            transaction: txDetails,
            chainId,
            address: txDetails?.from as string,
          });
        }
      });
    } else {
      logger.error(new RainbowError(`[SignTransactionSheet]: Tx failure - ${formattedDappUrl}`), {
        dappName: transactionDetails?.dappName,
        dappUrl: transactionDetails?.dappUrl,
        formattedDappUrl,
        rpcMethod: req?.method,
        network: chainsName[chainId] as Network,
      });
      // If the user is using a hardware wallet, we don't want to close the sheet on an error
      if (!accountInfo.isHardwareWallet) {
        await onCancel(response?.error);
      }
    }
  }, [
    transactionDetails.payload,
    transactionDetails.dappName,
    transactionDetails.dappUrl,
    transactionDetails.imageUrl,
    accountInfo.address,
    accountInfo.isHardwareWallet,
    chainId,
    selectedGasFee,
    provider,
    req,
    source,
    closeScreen,
    nativeAssetBalance,
    gasLimit,
    onSuccessCallback,
    formattedDappUrl,
    onCancel,
  ]);

  const handleSignMessage = useCallback(async () => {
    if (message === undefined) return onCancel(new Error('Missing signing message'));

    const existingWallet = await executeFn(loadWallet, {
      screen: SCREEN_FOR_REQUEST_SOURCE[source],
      operation: TimeToSignOperation.KeychainRead,
    })({
      address: toChecksumAddress(accountInfo.address),
      provider,
      timeTracking: {
        screen: SCREEN_FOR_REQUEST_SOURCE[source],
        operation: TimeToSignOperation.Authentication,
      },
    });

    if (!existingWallet) {
      return;
    }
    const signMessage = transactionDetails.payload.method === PERSONAL_SIGN ? signPersonalMessage : signTypedDataMessage;
    const response = await executeFn(signMessage, {
      screen: SCREEN_FOR_REQUEST_SOURCE[source],
      operation: TimeToSignOperation.SignTransaction,
    })(message, provider, existingWallet);

    if (response?.result) {
      analytics.track(analytics.event.txRequestApprove, {
        source,
        requestType: 'signature',
        dappName: transactionDetails?.dappName,
        dappUrl: transactionDetails?.dappUrl,
        isHardwareWallet: accountInfo.isHardwareWallet,
        network: backendNetworksActions.getChainsName()[chainId] as Network,
      });
      onSuccessCallback?.(response.result);

      closeScreen(false);
    } else {
      await onCancel(response?.error);
    }
  }, [
    message,
    transactionDetails?.payload?.method,
    transactionDetails?.dappName,
    transactionDetails?.dappUrl,
    provider,
    chainId,
    source,
    accountInfo.address,
    accountInfo.isHardwareWallet,
    onSuccessCallback,
    closeScreen,
    onCancel,
  ]);

  const { onConfirm } = useConfirmTransaction({
    isMessageRequest,
    isBalanceEnough,
    isValidGas,
    handleSignMessage,
    handleConfirmTransaction,
  });

  const { submitFn, isAuthorizing } = useTransactionSubmission({
    isBalanceEnough,
    accountInfo,
    onConfirm,
    source,
  });

  // Intake rejects invalid requests; this keeps the sheet from signing one that got past it.
  const isValidRequest = useMemo(
    () => isValidSigningRequest(transactionDetails.payload.method, transactionDetails.payload.params, addressToUse),
    [addressToUse, transactionDetails.payload]
  );

  const canPressConfirm =
    isValidRequest &&
    !isAuthorizing &&
    (isMessageRequest || isBalanceEnough === false || (isBalanceEnough === true && !!selectedGasFee.gasFee?.estimatedFee));

  const primaryActionButtonLabel = useMemo(() => {
    if (isAuthorizing) {
      return i18n.t(i18n.l.walletconnect.simulation.buttons.confirming);
    }

    if (isBalanceEnough === false) {
      return i18n.t(i18n.l.walletconnect.simulation.buttons.buy_native_token, { symbol: nativeAsset.symbol });
    }

    return i18n.t(i18n.l.walletconnect.simulation.buttons.confirm);
  }, [isAuthorizing, isBalanceEnough, nativeAsset.symbol]);

  const primaryActionButtonColor = opacity(transactionReverted ? colors.red : colors.appleBlue, canPressConfirm ? 1 : 0.6);

  const onPressCancel = useCallback(() => onCancel(), [onCancel]);

  return (
    <PanGestureHandler enabled={Platform.OS === 'ios'}>
      <Animated.View>
        <Inset bottom={{ custom: SCREEN_BOTTOM_INSET }}>
          <Box height="full" justifyContent="flex-end" style={{ gap: 24 }} width="full">
            <Box
              as={Animated.View}
              borderRadius={39}
              paddingBottom="24px"
              paddingHorizontal="20px"
              paddingTop="32px"
              style={{
                backgroundColor: isDarkMode ? '#191A1C' : surfacePrimary,
                zIndex: 2,
              }}
            >
              <Box style={{ gap: 24 }}>
                <Inset horizontal="12px" right={{ custom: 110 }}>
                  <Inline alignVertical="center" space="12px" wrap={false}>
                    <Box
                      height={{ custom: 44 }}
                      style={{
                        backgroundColor: isDarkMode ? globalColors.white10 : '#FBFCFD',
                        borderRadius: 12,
                        shadowColor: isDarkMode ? colors.trueBlack : colors.dark,
                        shadowOffset: {
                          width: 0,
                          height: 18,
                        },
                        shadowOpacity: isDarkMode ? 1 : 0.12,
                        shadowRadius: 27,
                      }}
                      width={{ custom: 44 }}
                    >
                      <Image
                        source={{
                          uri: maybeSignUri(signingDapp?.icon || transactionDetails.imageUrl, {
                            w: 44 * PixelRatio.get(),
                          }),
                        }}
                        style={{ borderRadius: 12, height: 44, width: 44 }}
                      />
                    </Box>
                    <Stack space="12px">
                      <Inline alignVertical="center" space={{ custom: 5 }} wrap={false}>
                        <Text color="label" numberOfLines={1} size="20pt" weight="heavy">
                          {signingDapp?.name || transactionDetails.dappName}
                        </Text>
                        {signingDapp?.verified ? <VerifiedBadge /> : null}
                      </Inline>
                      <Text color="labelTertiary" size="15pt" weight="bold">
                        {isMessageRequest
                          ? i18n.t(i18n.l.walletconnect.simulation.titles.message_request)
                          : i18n.t(i18n.l.walletconnect.simulation.titles.transaction_request)}
                      </Text>
                    </Stack>
                  </Inline>
                </Inset>

                <SigningRequestCards
                  key={simulationRequest.previewId}
                  request={simulationRequest}
                  currency={currency}
                  insufficientBalance={isBalanceEnough === false}
                />

                <Box pointerEvents="none" style={{ zIndex: -1 }}>
                  <Inset horizontal="12px">
                    <Inline alignVertical="center" space="12px" wrap={false}>
                      {accountInfo.accountImage ? (
                        <ImageAvatar image={accountInfo.accountImage} size="signing" />
                      ) : (
                        <ContactAvatar
                          color={
                            accountInfo.accountColor == null || isNaN(accountInfo.accountColor) ? colors.skeleton : accountInfo.accountColor
                          }
                          size="signing"
                          value={accountInfo.accountSymbol}
                        />
                      )}
                      <Stack space="10px">
                        <Inline space="3px" wrap={false}>
                          <Text color="labelTertiary" size="15pt" weight="semibold">
                            {i18n.t(i18n.l.walletconnect.simulation.profile_section.signing_with)}
                          </Text>
                          <Text color="label" size="15pt" weight="bold" numberOfLines={1}>
                            {accountInfo.accountName || abbreviateAddress(addressToUse, 4, 6)}
                          </Text>
                        </Inline>
                        {isMessageRequest ? (
                          <Text color="labelQuaternary" size="13pt" weight="semibold">
                            {i18n.t(i18n.l.walletconnect.simulation.profile_section.free_to_sign)}
                          </Text>
                        ) : (
                          <Box style={{ height: 9 }}>
                            <Inline alignVertical="center" space={{ custom: 5 }} wrap={false}>
                              <Bleed vertical="4px">
                                <ChainImage chainId={chainId} size={12} position="relative" />
                              </Bleed>
                              <Text color="labelQuaternary" size="13pt" weight="semibold">
                                {nativeAssetBalance?.balance?.display ?? `— ${nativeAsset.symbol}`}{' '}
                                {i18n.t(i18n.l.walletconnect.simulation.profile_section.on_network, {
                                  network: backendNetworksActions.getChainsName()[chainId],
                                })}
                              </Text>
                            </Inline>
                          </Box>
                        )}
                      </Stack>
                    </Inline>
                  </Inset>
                </Box>

                <Columns space="16px">
                  <SheetActionButton
                    color={isDarkMode ? globalColors.blueGrey100 : '#F5F5F7'}
                    isTransparent
                    label={i18n.t(i18n.l.walletconnect.simulation.buttons.cancel)}
                    textColor={label}
                    onPress={onPressCancel}
                    size="big"
                    weight="bold"
                  />
                  <SheetActionButton
                    testID="sign-transaction"
                    label={primaryActionButtonLabel}
                    newShadows
                    onPress={submitFn}
                    disabled={!canPressConfirm}
                    size="big"
                    weight="heavy"
                    color={primaryActionButtonColor}
                  />
                </Columns>
              </Box>

              {/* Extra ScrollView to prevent the sheet from hijacking the real ScrollViews */}
              {Platform.OS === 'ios' && (
                <Box height={{ custom: 0 }} pointerEvents="none" position="absolute" style={{ opacity: 0 }}>
                  <ScrollView scrollEnabled={false} />
                </Box>
              )}
            </Box>

            {source === RequestSource.BROWSER && (
              <Box
                height={{ custom: 160 }}
                position="absolute"
                style={{ bottom: -24, zIndex: 0, backgroundColor: isDarkMode ? globalColors.grey100 : '#FBFCFD' }}
                width={{ custom: deviceUtils.dimensions.width }}
              >
                <Box height="full" width="full" style={{ backgroundColor: 'rgba(0, 0, 0, 0.7)' }} />
              </Box>
            )}

            {!isMessageRequest && (
              <Box alignItems="center" justifyContent="center" style={{ height: 30, zIndex: 1 }}>
                <GasSpeedButton
                  marginTop={0}
                  horizontalPadding={20}
                  chainId={chainId}
                  theme={'dark'}
                  marginBottom={0}
                  fallbackColor={transactionReverted ? colors.red : undefined}
                />
              </Box>
            )}
          </Box>
        </Inset>
      </Animated.View>
    </PanGestureHandler>
  );
}
