import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InteractionManager, Keyboard, Platform, StyleSheet, View, type TextInput } from 'react-native';

import { useRoute, type RouteProp } from '@react-navigation/native';
import { createQueryStore } from '@storesjs/stores';
import { isEmpty, isEqual, isString } from 'lodash';
import { useDebounce } from 'use-debounce';
import { getAddress, isAddress } from 'viem';

import { analytics } from '@/analytics';
import { Column } from '@/components/layout';
import NoResults, { NoResultsType } from '@/components/list/NoResults';
import { SheetActionButton } from '@/components/sheet';
import { AssetType } from '@/entities/assetTypes';
import { type ParsedAddressAsset } from '@/entities/tokens';
import { type UniqueAsset } from '@/entities/uniqueAssets';
import { getNameService, isValidAddressOrDomainFormat } from '@/features/address/core/address';
import { resolveNameOrAddress } from '@/features/address/data/resolveAddress';
import { PROFILES } from '@/features/config/constants/experimental';
import { useExperimentalFlag } from '@/features/config/hooks/experimentalHooks';
import { convertAmountAndPriceToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import { SmartWalletActivationCallout } from '@/features/delegation/components/SmartWalletActivationCallout';
import { useEnsImageStore } from '@/features/ens/data/stores/imageStore';
import { useENSProfile } from '@/features/ens/hooks/useENSProfile';
import { useENSRegistrationActionHandler } from '@/features/ens/hooks/useENSRegistrationActionHandler';
import { REGISTRATION_STEPS } from '@/features/ens/utils/helpers';
import { GasSpeedButton } from '@/features/gas/components/GasSpeedButton';
import useGas from '@/features/gas/hooks/useGas';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { time } from '@/framework/core/utils/time';
import styled from '@/framework/ui/styled-thing';
import { isNativeAsset } from '@/handlers/assets';
import { assetIsParsedAddressAsset, assetIsUniqueAsset, buildTransferTransaction, estimateGasLimit } from '@/handlers/web3';
import { convertAmountFromNativeValue, formatInputDecimals, greaterThan, greaterThanOrEqualTo } from '@/helpers/utilities';
import useAccountSettings from '@/hooks/useAccountSettings';
import { useCleanup } from '@/hooks/useCleanup';
import useCoinListEditOptions from '@/hooks/useCoinListEditOptions';
import useColorForAsset from '@/hooks/useColorForAsset';
import useContacts from '@/hooks/useContacts';
import { usePersistentDominantColorFromImage } from '@/hooks/usePersistentDominantColorFromImage';
import usePrevious from '@/hooks/usePrevious';
import useUserAccounts from '@/hooks/useUserAccounts';
import * as i18n from '@/languages';
import { logger, RainbowError } from '@/logger';
import { useNavigation } from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { type RootStackParamList } from '@/navigation/types';
import { rainbowTokenList } from '@/references/rainbow-token-list';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { getWallets, useAccountAddress, useIsHardwareWallet } from '@/state/wallets/walletsStore';
import { borders } from '@/styles';
import { useTheme, type ThemeContextProps } from '@/theme/ThemeContext';
import { deviceUtils } from '@/utils/deviceUtils';
import ethereumUtils from '@/utils/ethereumUtils';
import isLowerCaseMatch from '@/utils/isLowerCaseMatch';
import safeAreaInsetValues from '@/utils/safeAreaInsetValues';

import { SendAssetForm } from '../components/SendAssetForm';
import { SendAssetList } from '../components/SendAssetList';
import { SendContactList } from '../components/SendContactList';
import { SendHeader } from '../components/SendHeader';
import { useMaxSendableBalance } from '../hooks/useMaxSendableBalance';
import { useSendableUniqueTokens } from '../hooks/useSendableUniqueTokens';
import { useSendChainState } from '../hooks/useSendChainState';
import { useSendSheetInputRefs } from '../hooks/useSendSheetInputRefs';
import { useSendSubmit } from '../hooks/useSendSubmit';
import { useSponsoredSendPreparation } from '../hooks/useSponsoredSendPreparation';
import { getSendGasLimitEstimateKey, isSendGasLimitEstimateConfirmed, type SendGasLimitEstimate } from '../utils/sendGasLimit';
import { getSendSubmitButtonState } from '../utils/sendSheetUtils';
import { getDefaultCheckboxes } from './SendConfirmationSheet';

const sheetHeight = deviceUtils.dimensions.height - (Platform.OS === 'android' ? 30 : 10);

type ComponentPropsWithTheme = {
  theme: ThemeContextProps;
};

const Container = styled(View)({
  backgroundColor: ({ theme: { colors } }: ComponentPropsWithTheme) => colors.transparent,
  flex: 1,
  paddingTop: Platform.OS === 'ios' ? 0 : safeAreaInsetValues.top,
  width: '100%',
});

const SheetContainer = styled(Column).attrs({
  align: 'center',
  flex: 1,
})({
  ...borders.buildRadiusAsObject('top', Platform.OS === 'ios' ? 0 : 16),
  backgroundColor: ({ theme: { colors } }: ComponentPropsWithTheme) => colors.white,
  height: sheetHeight,
  width: '100%',
});

const SubmitButtonContainer = styled(View)({
  width: '100%',
});

const styles = StyleSheet.create({
  smartWalletActivationCallout: {
    marginTop: 16,
    width: '100%',
  },
});

const validateRecipient = (toAddress?: string, tokenAddress?: string) => {
  if (!toAddress || toAddress?.toLowerCase() === tokenAddress?.toLowerCase()) {
    return false;
  }

  // Don't allow send to known ERC20 contracts on mainnet
  if (rainbowTokenList.RAINBOW_TOKEN_LIST[toAddress.toLowerCase()]) {
    return false;
  }
  return true;
};

const validateRecipientDamagedState = (toAddress?: string) => {
  const wallets = getWallets();
  if (wallets) {
    const internalWallet = Object.values(wallets).find(wallet =>
      wallet.addresses.some(address => isLowerCaseMatch(address.address, toAddress))
    );
    if (internalWallet?.damaged) {
      return false;
    }
  }
  return true;
};

const GAS_LIMIT_ESTIMATE_RETRY_DELAY = time.seconds(5);

const hasSufficientAssetBalance = (assetAmount: string, maxSendableBalance: string): boolean =>
  !assetAmount || greaterThanOrEqualTo(maxSendableBalance || '0', assetAmount);

export function SendSheet() {
  const { navigate } = useNavigation();
  const sortedAssets = useUserAssetsStore(state => state.userAssets);
  const isLoadingUserAssets = useUserAssetsStore(state => state.getStatus('isInitialLoad'));
  const {
    gasFeeParamsBySpeed,
    gasLimit,
    isSufficientGas,
    isValidGas,
    selectedGasFee,
    startPollingGasFees,
    stopPollingGasFees,
    updateDefaultGasLimit,
    updateTxFee,
    l1GasFeeOptimism,
  } = useGas({ enableTracking: true });
  const recipientFieldRef = useRef<TextInput | null>(null);
  const profilesEnabled = useExperimentalFlag(PROFILES);

  const { contacts, onRemoveContact, filteredContacts } = useContacts();
  const { userAccounts, watchedAccounts } = useUserAccounts();
  const { sendableUniqueTokens } = useSendableUniqueTokens();
  const { nativeCurrency, chainId } = useAccountSettings();
  const accountAddress = useAccountAddress();
  const isHardwareWallet = useIsHardwareWallet();

  const { action: transferENS } = useENSRegistrationActionHandler({
    step: REGISTRATION_STEPS.TRANSFER,
  });

  const hiddenAssets = useUserAssetsStore(state => state.hiddenAssets);
  const { pinnedCoinsObj } = useCoinListEditOptions();
  const [amountDetails, setAmountDetails] = useState({
    assetAmount: '',
    isSufficientBalance: false,
    nativeAmount: '',
  });
  const [currentInput, setCurrentInput] = useState('');

  const { params } = useRoute<RouteProp<RootStackParamList, typeof Routes.SEND_SHEET>>();
  const assetOverride = params?.asset;
  const prevAssetOverride = usePrevious(assetOverride);

  const recipientOverride = params?.address;
  const nativeAmountOverride = params?.nativeAmount;
  const [recipient, setRecipient] = useState('');
  const [validatedRecipient, setValidatedRecipient] = useState<string | null>(null);
  const [nickname, setNickname] = useState('');
  const [selected, setSelected] = useState<ParsedAddressAsset | UniqueAsset | undefined>();
  const [maxEnabled, setMaxEnabled] = useState(false);

  const [debouncedRecipient] = useDebounce(recipient, 500);
  const [debouncedAssetAmount] = useDebounce(amountDetails.assetAmount, 500);

  const input = recipient.trim();
  const address = useMemo(() => (isAddress(input) ? getAddress(input) : null), [input]);
  const shouldResolveName = useMemo(
    () => address === null && input === debouncedRecipient.trim() && isValidAddressOrDomainFormat(input),
    [address, debouncedRecipient, input]
  );
  const destinationChainId = selected?.chainId ?? chainId;
  const recipientStore = useMemo(
    () =>
      createQueryStore({
        fetcher: (_params, controller) => resolveNameOrAddress(input, destinationChainId, controller?.signal),
        enabled: shouldResolveName,
        staleTime: Infinity,
        cacheTime: Infinity,
        retry: false,
        disableAutoRefetching: true,
      }),
    [input, destinationChainId, shouldResolveName]
  );
  useCleanup(() => recipientStore.getState().reset(), [recipientStore]);
  const resolvedAddress = recipientStore(s => s.getData());
  const recipientPending = recipientStore(s => s.getStatus('isInitialLoad'));
  const recipientError = recipientStore(s => s.error);
  const toAddress = address ?? (shouldResolveName ? resolvedAddress : null) ?? '';
  const isValidAddress = Boolean(toAddress);
  const canSelectAsset = isValidAddress || validatedRecipient === input;
  const isResolvingAddress = shouldResolveName && recipientPending;

  // Keep asset selection available while resolving the same recipient on another chain.
  useEffect(() => {
    setValidatedRecipient(previous => (isValidAddress || previous === input ? input : null));
  }, [input, isValidAddress]);

  const theme = useTheme();
  const { colors, isDarkMode } = theme;

  const { nativeCurrencyInputRef, setLastFocusedInputHandle, assetInputRef } = useSendSheetInputRefs();

  const showEmptyState = !canSelectAsset;
  const showAssetList = canSelectAsset && isEmpty(selected);
  const showAssetForm = canSelectAsset && !isEmpty(selected);

  const isUniqueAsset = assetIsUniqueAsset(selected);
  const selectedAddressAsset = selected && assetIsParsedAddressAsset(selected) ? selected : undefined;
  const isENS = selected?.type === AssetType.ens;

  const { currentChainId, currentProvider, isL2 } = useSendChainState({
    accountChainId: chainId,
    selectedAssetChainId: selected?.chainId,
    startPollingGasFees,
    stopPollingGasFees,
  });

  // Native sends only show a fee and allow Review once the gas limit comes from an estimate of the transaction on screen,
  // never from the 21000 default (too low since Glamsterdam for a transfer to a new account).
  const [gasLimitEstimate, setGasLimitEstimate] = useState<SendGasLimitEstimate | null>(null);
  const [gasLimitEstimateRetryCount, setGasLimitEstimateRetryCount] = useState(0);
  const latestGasLimitEstimateKey = useRef<string | null>(null);
  const isNativeSend = !!selectedAddressAsset && isNativeAsset(selectedAddressAsset.address, currentChainId);
  const nativeSendGasLimitEstimateKey =
    isNativeSend && selectedAddressAsset && toAddress
      ? getSendGasLimitEstimateKey({
          amount: amountDetails.assetAmount,
          assetAddress: selectedAddressAsset.address,
          chainId: currentChainId,
          toAddress,
        })
      : null;

  const {
    canUseSponsoredSend,
    hasResolvedSponsoredSend,
    isPreparingSponsoredSend,
    isSponsoredSend,
    isSponsorshipSupported,
    preparedCall: sponsoredSendPreparedCall,
    preparedCalls: sponsoredSendPreparedCalls,
    shouldShowSponsoredSendGas,
  } = useSponsoredSendPreparation({
    accountAddress,
    amount: amountDetails.assetAmount,
    chainId: currentChainId,
    debouncedAmount: debouncedAssetAmount,
    isENS,
    isValidAddress,
    provider: currentProvider,
    selected: selectedAddressAsset,
    toAddress,
  });
  const { maxSendableBalance, updateMaxSendableBalance } = useMaxSendableBalance({ ignoreGasFee: isSponsorshipSupported });

  let colorForAsset = useColorForAsset(selectedAddressAsset, undefined, false, true);
  const uniqueAssetColor = usePersistentDominantColorFromImage(isUniqueAsset ? selected?.images.lowResUrl : null) ?? colors.appleBlue;
  if (isUniqueAsset) {
    colorForAsset = uniqueAssetColor;
  }

  const ensName = isENS ? selected?.name : '';
  const ensProfile = useENSProfile(ensName, { supportedRecordsOnly: false });

  const sendUpdateAssetAmount = useCallback(
    (newAssetAmount: string) => {
      const _assetAmount = newAssetAmount.replace(/[^0-9.]/g, '');
      let _nativeAmount = '';
      if (_assetAmount.length) {
        const priceUnit = !isUniqueAsset ? (selected?.price?.value ?? 0) : (selected?.floorPrice ?? 0);
        const { amount: convertedNativeAmount } = convertAmountAndPriceToNativeDisplay(_assetAmount, priceUnit, nativeCurrency);
        _nativeAmount = formatInputDecimals(convertedNativeAmount, _assetAmount);
      }

      const _isSufficientBalance = hasSufficientAssetBalance(_assetAmount, maxSendableBalance);

      setAmountDetails({
        assetAmount: _assetAmount,
        isSufficientBalance: _isSufficientBalance,
        nativeAmount: _nativeAmount,
      });
    },
    [isUniqueAsset, maxSendableBalance, nativeCurrency, selected]
  );

  const sendUpdateSelected = useCallback(
    (newSelected: ParsedAddressAsset | UniqueAsset | undefined) => {
      if (isEqual(newSelected, selected)) return;
      updateMaxSendableBalance(newSelected);
      if (assetIsUniqueAsset(newSelected)) {
        setAmountDetails({
          assetAmount: '1',
          isSufficientBalance: true,
          nativeAmount: '0',
        });

        if (selected?.uniqueId !== newSelected?.uniqueId) {
          setSelected({
            ...newSelected,
            symbol: newSelected.collectionName ?? undefined,
          });
        }
      } else {
        setSelected(newSelected);
        sendUpdateAssetAmount('');
      }
    },
    [selected, sendUpdateAssetAmount, updateMaxSendableBalance]
  );

  // Update all fields passed via params if needed
  useEffect(() => {
    if (!selected || isUniqueAsset) return;

    const newMaxSendableBalance = updateMaxSendableBalance(selected);
    setAmountDetails(currentAmountDetails => {
      const isSufficientBalance = hasSufficientAssetBalance(currentAmountDetails.assetAmount, newMaxSendableBalance);
      if (currentAmountDetails.isSufficientBalance === isSufficientBalance) return currentAmountDetails;

      return {
        ...currentAmountDetails,
        isSufficientBalance,
      };
    });
  }, [isUniqueAsset, isSponsorshipSupported, selected, updateMaxSendableBalance]);

  useEffect(() => {
    if (recipientOverride && !recipient) {
      setRecipient(recipientOverride);
    }

    if (assetOverride && assetOverride !== prevAssetOverride) {
      sendUpdateSelected(assetOverride);
      updateMaxSendableBalance(assetOverride);
    }

    if (nativeAmountOverride && maxSendableBalance) {
      sendUpdateAssetAmount(nativeAmountOverride);
    }
  }, [
    amountDetails,
    assetOverride,
    maxSendableBalance,
    nativeAmountOverride,
    prevAssetOverride,
    recipient,
    recipientOverride,
    sendUpdateAssetAmount,
    sendUpdateSelected,
    updateMaxSendableBalance,
  ]);

  const onChangeNativeAmount = useCallback(
    (newNativeAmount: string) => {
      if (!isString(newNativeAmount)) return;
      if (maxEnabled) {
        setMaxEnabled(false);
      }
      const _nativeAmount = newNativeAmount.replace(/[^0-9.]/g, '');
      let _assetAmount = '';
      if (_nativeAmount.length) {
        const priceUnit = !isUniqueAsset ? (selected?.price?.value ?? 0) : 0;
        const decimals = !isUniqueAsset ? (typeof selected?.decimals === 'number' ? selected.decimals : 18) : 0;
        const convertedAssetAmount = convertAmountFromNativeValue(_nativeAmount, priceUnit, decimals);
        _assetAmount = formatInputDecimals(convertedAssetAmount, _nativeAmount);
      }

      const _isSufficientBalance = hasSufficientAssetBalance(_assetAmount, maxSendableBalance);
      setAmountDetails({
        assetAmount: _assetAmount,
        isSufficientBalance: _isSufficientBalance,
        nativeAmount: _nativeAmount,
      });
      analytics.track(analytics.event.changedNativeCurrencyInputSend);
    },
    [maxEnabled, maxSendableBalance, isUniqueAsset, selected]
  );

  useEffect(() => {
    if (maxEnabled) {
      const newBalanceAmount = updateMaxSendableBalance(selected);
      sendUpdateAssetAmount(newBalanceAmount);
    }
    // we want to listen to the gas fee and update when it changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, sendUpdateAssetAmount, updateMaxSendableBalance, selectedGasFee, maxEnabled]);

  const onChangeAssetAmount = useCallback(
    (newAssetAmount: string) => {
      if (isString(newAssetAmount)) {
        if (maxEnabled) {
          setMaxEnabled(false);
        }
        sendUpdateAssetAmount(newAssetAmount);
        analytics.track(analytics.event.changedTokenInputSend);
      }
    },
    [maxEnabled, sendUpdateAssetAmount]
  );

  const updateTxFeeForOptimism = useCallback(
    async (updatedGasLimit: string) => {
      if (!selected || !currentProvider) return;

      const txData = await buildTransferTransaction(
        {
          address: accountAddress,
          amount: amountDetails.assetAmount,
          asset: selected as ParsedAddressAsset,
          gasLimit: updatedGasLimit,
          recipient: toAddress,
        },
        currentProvider,
        currentChainId
      );
      const l1GasFeeOptimism = await ethereumUtils.calculateL1FeeOptimism(txData, currentProvider);
      updateTxFee(updatedGasLimit, null, l1GasFeeOptimism);
    },
    [accountAddress, amountDetails.assetAmount, currentChainId, currentProvider, selected, toAddress, updateTxFee]
  );

  const { submitTransaction } = useSendSubmit({
    accountAddress,
    amountDetails,
    currentChainId,
    currentProvider,
    ens: { ensName, ensProfile, isENS, transferENS },
    gas: { gasLimit, isSufficientGas, isValidGas, selectedGasFee, updateTxFee, updateTxFeeForOptimism },
    isHardwareWallet,
    isSponsoredSend,
    nativeCurrency,
    recipient: { isValidAddress, recipient, toAddress },
    selected,
    sponsoredSendPreparedCall,
    sponsoredSendPreparedCalls,
  });

  const recipientErrorMessage =
    !toAddress && shouldResolveName && !recipientPending
      ? i18n.t(recipientError ? i18n.l.error_boundary.something_went_wrong : i18n.l.modal.invalid_address)
      : null;

  const { buttonDisabled, buttonLabel } = useMemo(() => {
    if (recipientErrorMessage) {
      return { buttonDisabled: true, buttonLabel: recipientErrorMessage };
    }

    if (!toAddress || currentChainId !== destinationChainId || currentProvider?._network?.chainId !== destinationChainId) {
      return { buttonDisabled: true, buttonLabel: i18n.t(i18n.l.button.confirm_exchange.loading) };
    }
    // An amount above the balance can't be estimated; let the insufficient funds state show instead of waiting
    const isGasLimitReady =
      !isNativeSend ||
      !amountDetails.isSufficientBalance ||
      isSendGasLimitEstimateConfirmed({
        currentGasLimit: gasLimit,
        currentKey: nativeSendGasLimitEstimateKey,
        estimate: gasLimitEstimate,
      });
    const isGasFeeReady =
      !isEmpty(gasFeeParamsBySpeed) &&
      Boolean(selectedGasFee) &&
      !isEmpty(selectedGasFee?.gasFee) &&
      (!useBackendNetworksStore.getState().getNeedsL1SecurityFeeChains().includes(currentChainId) || l1GasFeeOptimism !== null) &&
      isGasLimitReady;

    return getSendSubmitButtonState({
      assetAmount: amountDetails.assetAmount,
      canUseSponsoredSend,
      hasResolvedSponsoredSend,
      isENS,
      isENSProfileLoaded: ensProfile.hasTransferData,
      isGasFeeReady,
      isPreparingSponsoredSend,
      isSponsoredSend,
      isSufficientBalance: amountDetails.isSufficientBalance,
      isSufficientGas,
      isValidGas,
      nativeAssetSymbol: useBackendNetworksStore.getState().getChainsNativeAsset()[currentChainId || ChainId.mainnet]?.symbol,
      sponsoredAmountIsStale: debouncedAssetAmount !== amountDetails.assetAmount,
    });
  }, [
    currentProvider,
    destinationChainId,
    recipientErrorMessage,
    amountDetails.assetAmount,
    amountDetails.isSufficientBalance,
    canUseSponsoredSend,
    debouncedAssetAmount,
    isENS,
    ensProfile.hasTransferData,
    gasFeeParamsBySpeed,
    gasLimit,
    gasLimitEstimate,
    isNativeSend,
    nativeSendGasLimitEstimateKey,
    selectedGasFee,
    toAddress,
    currentChainId,
    l1GasFeeOptimism,
    hasResolvedSponsoredSend,
    isPreparingSponsoredSend,
    isSponsoredSend,
    isSufficientGas,
    isValidGas,
  ]);

  const showConfirmationSheet = useCallback(() => {
    if (buttonDisabled || !selected || !toAddress) return;
    const tokenAddress = !isUniqueAsset ? selected?.address : undefined;
    const validRecipient = validateRecipient(toAddress, tokenAddress);
    assetInputRef?.current?.blur();
    nativeCurrencyInputRef?.current?.blur();
    if (!validRecipient) {
      navigate(Routes.EXPLAIN_SHEET, {
        onClose: () => {
          // Nasty workaround to take control over useMagicAutofocus :S
          InteractionManager.runAfterInteractions(() => {
            setTimeout(() => {
              recipientFieldRef?.current?.focus();
            }, 210);
          });
        },
        type: 'sending_funds_to_contract',
      });
      return;
    }
    const validRecipientDamagedState = validateRecipientDamagedState(toAddress);
    if (!validRecipientDamagedState) {
      navigate(Routes.WALLET_ERROR_SHEET);
      return;
    }
    const checkboxes = getDefaultCheckboxes({
      ensProfile,
      isENS,
      chainId,
      toAddress,
    });
    navigate(Routes.SEND_CONFIRMATION_SHEET, {
      amountDetails: amountDetails,
      asset: selected,
      callback: submitTransaction,
      checkboxes,
      ensProfile,
      isENS,
      isL2,
      isSponsored: isSponsoredSend,
      isUniqueAsset,
      chainId: currentChainId,
      profilesEnabled,
      to: recipient,
      toAddress,
    });
  }, [
    buttonDisabled,
    selected,
    recipient,
    toAddress,
    isUniqueAsset,
    assetInputRef,
    nativeCurrencyInputRef,
    ensProfile,
    isENS,
    chainId,
    navigate,
    amountDetails,
    submitTransaction,
    isL2,
    isSponsoredSend,
    currentChainId,
    profilesEnabled,
  ]);

  const onResetAssetSelection = useCallback(() => {
    analytics.track(analytics.event.resetAssetSelectionSend);
    sendUpdateSelected(undefined);
    setMaxEnabled(false);
  }, [sendUpdateSelected]);

  const onChangeInput = useCallback(
    (text: string) => {
      setCurrentInput(text);
      setRecipient(text);
      setNickname(text);
      if (profilesEnabled && getNameService(text) === 'ens') {
        void Promise.allSettled([
          useEnsImageStore.getState().load({ name: text, field: 'avatar' }),
          useEnsImageStore.getState().load({ name: text, field: 'header' }),
        ]);
      }
    },
    [profilesEnabled]
  );

  useEffect(() => {
    updateDefaultGasLimit();
  }, [updateDefaultGasLimit]);

  useEffect(() => {
    if (showAssetList || (showAssetForm && assetIsUniqueAsset(selected))) {
      Keyboard.dismiss();
    }
  }, [selected, showAssetForm, showAssetList]);

  useEffect(() => {
    if (!currentProvider?._network?.chainId) return;

    const assetChainId = selected?.chainId;
    const currentProviderChainId = currentProvider._network.chainId;

    if (
      selected &&
      !!accountAddress &&
      !isSponsoredSend &&
      greaterThan(amountDetails.assetAmount, 0) &&
      assetChainId === currentChainId &&
      currentProviderChainId === currentChainId &&
      toAddress &&
      !isEmpty(selected)
    ) {
      const estimateKey = nativeSendGasLimitEstimateKey;
      latestGasLimitEstimateKey.current = estimateKey;
      const isStaleEstimate = () => estimateKey !== null && latestGasLimitEstimateKey.current !== estimateKey;

      estimateGasLimit(
        {
          address: accountAddress,
          amount: amountDetails.assetAmount,
          asset: selected as ParsedAddressAsset,
          recipient: toAddress,
        },
        false,
        currentProvider,
        currentChainId
      )
        .then(async gasLimit => {
          if (isStaleEstimate()) return;
          if (gasLimit && useBackendNetworksStore.getState().getNeedsL1SecurityFeeChains().includes(currentChainId)) {
            updateTxFeeForOptimism(gasLimit);
          } else {
            updateTxFee(gasLimit, null);
          }
          if (estimateKey) setGasLimitEstimate({ key: estimateKey, gasLimit });
        })
        .catch(e => {
          if (isStaleEstimate()) return;
          logger.error(new RainbowError(`[SendSheet]: error calculating gas limit: ${e}`));
          updateTxFee(null, null);
          if (estimateKey) setGasLimitEstimate({ key: estimateKey, gasLimit: null });
        });
    }
  }, [
    accountAddress,
    amountDetails.assetAmount,
    currentProvider,
    gasLimitEstimateRetryCount,
    nativeSendGasLimitEstimateKey,
    isSponsoredSend,
    recipient,
    selected,
    toAddress,
    updateTxFee,
    updateTxFeeForOptimism,
    chainId,
    currentChainId,
    isUniqueAsset,
  ]);

  // Restarting gas polling (on open or on a chain switch) resets the stored gas limit, and the next price update fills in
  // the 21000 default. If that lands after the estimate, put the estimated limit back instead of leaving Review on Loading.
  const reappliedGasLimitEstimate = useRef<string | null>(null);
  useEffect(() => {
    if (!gasLimitEstimate?.gasLimit || gasLimitEstimate.key !== nativeSendGasLimitEstimateKey) return;
    if (gasLimit !== null && gasLimit !== undefined && String(gasLimit) === gasLimitEstimate.gasLimit) {
      reappliedGasLimitEstimate.current = null;
      return;
    }
    const reapplyKey = `${gasLimitEstimate.key}:${gasLimitEstimate.gasLimit}:${gasLimit}`;
    if (reappliedGasLimitEstimate.current === reapplyKey) return;
    reappliedGasLimitEstimate.current = reapplyKey;
    if (useBackendNetworksStore.getState().getNeedsL1SecurityFeeChains().includes(currentChainId)) {
      updateTxFeeForOptimism(gasLimitEstimate.gasLimit);
    } else {
      updateTxFee(gasLimitEstimate.gasLimit, null);
    }
  }, [currentChainId, gasLimit, gasLimitEstimate, nativeSendGasLimitEstimateKey, updateTxFee, updateTxFeeForOptimism]);

  // A failed native send estimate keeps Review disabled, so retry it until it succeeds or the inputs change
  useEffect(() => {
    if (!gasLimitEstimate || gasLimitEstimate.gasLimit || !amountDetails.isSufficientBalance) return;
    if (gasLimitEstimate.key !== nativeSendGasLimitEstimateKey) return;
    const timeout = setTimeout(() => setGasLimitEstimateRetryCount(count => count + 1), GAS_LIMIT_ESTIMATE_RETRY_DELAY);
    return () => clearTimeout(timeout);
  }, [amountDetails.isSufficientBalance, gasLimitEstimate, nativeSendGasLimitEstimateKey]);

  useEffect(() => {
    if (isLoadingUserAssets || !sortedAssets) return;
    const params = { screen: 'send' as const, no_icon: 0, no_price: 0, total_tokens: sortedAssets.size };
    for (const asset of sortedAssets.values()) {
      if (!asset.icon_url) params.no_icon += 1;
      if (!asset.price?.relative_change_24h) params.no_price += 1;
    }
    analytics.track(analytics.event.tokenList, params);
  }, [isLoadingUserAssets, sortedAssets]);

  const isEmptyWallet = !sortedAssets?.size && !sendableUniqueTokens?.length;

  const filteredUserAccountsFromContacts = useMemo(() => {
    return userAccounts.filter(
      account => !filteredContacts.some(contact => contact.address.toLowerCase() === account.address.toLowerCase())
    );
  }, [userAccounts, filteredContacts]);

  return (
    <Container testID="send-sheet">
      <SheetContainer>
        <SendHeader
          contacts={contacts}
          fromProfile={params?.fromProfile}
          hideDivider={showAssetForm}
          isResolvingAddress={isResolvingAddress}
          toAddress={toAddress}
          nickname={nickname}
          onChangeAddressInput={onChangeInput}
          onPressPaste={(recipient: string) => {
            setRecipient(recipient);
          }}
          recipient={recipient}
          recipientFieldRef={recipientFieldRef}
          removeContact={onRemoveContact}
          showAssetList={showAssetList}
          userAccounts={filteredUserAccountsFromContacts}
          watchedAccounts={watchedAccounts}
        />
        {showEmptyState && (
          <SendContactList
            contacts={filteredContacts}
            currentInput={currentInput}
            onPressContact={(recipient: string, nickname: string) => {
              setRecipient(recipient);
              setNickname(nickname);
            }}
            removeContact={onRemoveContact}
            userAccounts={filteredUserAccountsFromContacts}
            watchedAccounts={watchedAccounts}
          />
        )}
        {showAssetList &&
          (!isEmptyWallet ? (
            <SendAssetList
              hiddenCoins={hiddenAssets}
              nativeCurrency={nativeCurrency}
              onSelectAsset={sendUpdateSelected}
              pinnedCoins={pinnedCoinsObj}
              sortedAssets={sortedAssets}
              theme={theme}
              uniqueTokens={sendableUniqueTokens}
            />
          ) : (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                width: '100%',
                height: sheetHeight,
                alignItems: 'center',
                justifyContent: 'center',
                bottom: 0,
              }}
            >
              <NoResults type={NoResultsType.Send} />
            </View>
          ))}
        {showAssetForm && (
          <SendAssetForm
            assetAmount={amountDetails.assetAmount}
            assetInputRef={assetInputRef}
            buttonRenderer={
              <SubmitButtonContainer>
                <SheetActionButton
                  color={colorForAsset}
                  disabled={buttonDisabled}
                  forceShadows
                  label={buttonLabel}
                  onPress={showConfirmationSheet}
                  scaleTo={buttonDisabled ? 1.025 : 0.9}
                  size="big"
                  testID="send-sheet-confirm"
                  weight="heavy"
                />
                {canUseSponsoredSend && (
                  <SmartWalletActivationCallout
                    address={accountAddress}
                    chainId={currentChainId}
                    style={styles.smartWalletActivationCallout}
                  />
                )}
              </SubmitButtonContainer>
            }
            colorForAsset={colorForAsset}
            nativeAmount={amountDetails.nativeAmount}
            nativeCurrency={nativeCurrency}
            nativeCurrencyInputRef={nativeCurrencyInputRef}
            onChangeAssetAmount={onChangeAssetAmount}
            onChangeNativeAmount={onChangeNativeAmount}
            onResetAssetSelection={onResetAssetSelection}
            selected={selected}
            sendMaxBalance={() => setMaxEnabled(true)}
            setLastFocusedInputHandle={setLastFocusedInputHandle}
            txSpeedRenderer={
              shouldShowSponsoredSendGas ? (
                <View style={{ height: 18 }} />
              ) : (
                <GasSpeedButton
                  asset={selectedAddressAsset}
                  fallbackColor={colorForAsset}
                  chainId={currentChainId}
                  horizontalPadding={0}
                  marginBottom={17}
                  theme={isDarkMode ? 'dark' : 'light'}
                />
              )
            }
          />
        )}
      </SheetContainer>
    </Container>
  );
}
