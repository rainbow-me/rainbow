import React, { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { type BigNumberish } from '@ethersproject/bignumber';
import { type BytesLike } from '@ethersproject/bytes';
import { type StaticJsonRpcProvider } from '@ethersproject/providers';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { BigNumber } from 'bignumber.js';
import { isEmpty } from 'lodash';
import Animated, { useSharedValue, withSpring } from 'react-native-reanimated';
import { useDispatch } from 'react-redux';

import Divider from '@/components/Divider';
import { opacity } from '@/design-system/utils/opacity';
import { canReplacePendingTransaction, GasFeeTypes, TransactionStatus, type GasFeeType } from '@/entities/transactions';
import { useEnsRegistrationStore } from '@/features/ens/data/stores/registrationStore';
import { GasSpeedButton } from '@/features/gas/components/GasSpeedButton';
import useGas from '@/features/gas/hooks/useGas';
import { updateGasFeeForSpeed } from '@/features/gas/redux/gas';
import { type LegacyTransactionGasParamAmounts, type TransactionGasParamAmounts } from '@/features/gas/types/gas';
import gasUtils from '@/features/gas/utils/gas';
import { parseGasParamsForTransaction } from '@/features/gas/utils/parseGas';
import { ChainId } from '@/features/network/types/backendNetworks';
import { getSpeedUpChainId, getSpeedUpGasLimit } from '@/features/transfer/utils/sendGasLimit';
import styled from '@/framework/ui/styled-thing';
import { estimateGas, getProvider, isL2Chain, toHex } from '@/handlers/web3';
import { WrappedAlert as Alert } from '@/helpers/alert';
import { greaterThan } from '@/helpers/utilities';
import useAccountSettings from '@/hooks/useAccountSettings';
import useDimensions from '@/hooks/useDimensions';
import * as i18n from '@/languages';
import { logger, RainbowError } from '@/logger';
import { sendTransaction } from '@/model/wallet';
import { useNavigation } from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { type RootStackParamList } from '@/navigation/types';
import ethUnits from '@/references/ethereum-units.json';
import { addNewTransaction } from '@/state/pendingTransactions/addNewTransaction';
import { useAccountAddress, useIsHardwareWallet } from '@/state/wallets/walletsStore';
import { position } from '@/styles';
import { useTheme, type ThemeContextProps } from '@/theme/ThemeContext';
import safeAreaInsetValues from '@/utils/safeAreaInsetValues';

import { Centered, Column, Row } from '../components/layout';
import { SheetActionButton, SheetActionButtonRow, SheetHandleFixedToTop, SheetKeyboardAnimation, SlackSheet } from '../components/sheet';
import Spinner from '../components/Spinner';
import { Emoji, Text } from '../components/text';

const { CUSTOM, URGENT } = gasUtils;

const springConfig = {
  damping: 500,
  mass: 3,
  stiffness: 1000,
};

type WithThemeContextProps = {
  deviceHeight: number;
  height: number;
  theme: ThemeContextProps;
};

const Container = styled(Centered).attrs({
  direction: 'column',
})(({ deviceHeight, height }: WithThemeContextProps) => ({
  ...(height && {
    height: height + deviceHeight,
  }),
  ...position.coverAsObject,
}));

const CenteredSheet = styled(Centered)({
  borderTopLeftRadius: 39,
  borderTopRightRadius: 39,
});

const ExtendedSheetBackground = styled(View)({
  backgroundColor: ({ theme: { colors } }: WithThemeContextProps) => colors.white,
  bottom: -800,
  height: 1000,
  position: 'absolute',
  width: '100%',
});

const LoadingSpinner = styled(Platform.OS === 'android' ? Spinner : ActivityIndicator).attrs(
  ({ theme: { colors } }: WithThemeContextProps) => ({
    color: opacity(colors.blueGreyDark, 0.3),
    size: 'large',
  })
)({});

const AnimatedContainer = Animated.createAnimatedComponent(Container);
const AnimatedSheet = Animated.createAnimatedComponent<ComponentProps<typeof CenteredSheet>>(CenteredSheet);

const GasSpeedButtonContainer = styled(Row).attrs({
  justify: 'center',
})({});

const CANCEL_TX = 'cancel';
const SPEED_UP = 'speed_up';
// i18n

const title = {
  get [CANCEL_TX]() {
    return i18n.t(i18n.l.wallet.transaction.speed_up.cancel_tx_title);
  },
  get [SPEED_UP]() {
    return i18n.t(i18n.l.wallet.transaction.speed_up.speed_up_title);
  },
};
// i18n

const text = {
  get [CANCEL_TX]() {
    return i18n.t(i18n.l.wallet.transaction.speed_up.cancel_tx_text);
  },
  get [SPEED_UP]() {
    return i18n.t(i18n.l.wallet.transaction.speed_up.speed_up_text);
  },
};

const calcGasParamRetryValue = (prevWeiValue: BigNumberish) => {
  const prevWeiValueBN = new BigNumber(prevWeiValue.toString());

  const newWeiValueBN = prevWeiValueBN.times(new BigNumber('110')).dividedBy(new BigNumber('100'));

  const newWeiValue = newWeiValueBN.toFixed(0);
  return Number(newWeiValue);
};

export function SpeedUpAndCancelSheet() {
  const { navigate, goBack } = useNavigation();
  const { chainId } = useAccountSettings();
  const accountAddress = useAccountAddress();
  const isHardwareWallet = useIsHardwareWallet();
  const dispatch = useDispatch();
  const { height: deviceHeight } = useDimensions();
  const { gasFeeParamsBySpeed, updateGasFeeOption, selectedGasFee, startPollingGasFees, stopPollingGasFees, updateTxFee } = useGas({
    enableTracking: true,
  });
  const calculatingGasLimit = useRef(false);
  const speedUrgentSelected = useRef(false);
  const {
    params: { type, tx, accentColor },
  } = useRoute<RouteProp<RootStackParamList, typeof Routes.SPEED_UP_AND_CANCEL_SHEET | typeof Routes.SPEED_UP_AND_CANCEL_BOTTOM_SHEET>>();

  const [ready, setReady] = useState(false);
  const [txType, setTxType] = useState<GasFeeType>();
  const [minGasPrice, setMinGasPrice] = useState(tx?.gasPrice ? calcGasParamRetryValue(tx.gasPrice) : undefined);
  const [minMaxPriorityFeePerGas, setMinMaxPriorityFeePerGas] = useState(
    tx?.maxPriorityFeePerGas ? calcGasParamRetryValue(tx.maxPriorityFeePerGas) : undefined
  );
  const [minMaxFeePerGas, setMinMaxFeePerGas] = useState(tx?.maxFeePerGas ? calcGasParamRetryValue(tx.maxFeePerGas) : undefined);
  const fetchedTx = useRef(false);
  const [currentChainId, setCurrentChainId] = useState<ChainId>(ChainId.mainnet);
  const [currentProvider, setCurrentProvider] = useState<StaticJsonRpcProvider>(getProvider({ chainId: ChainId.mainnet }));
  const [data, setData] = useState<BytesLike>();
  const [gasLimit, setGasLimit] = useState<BigNumberish>();
  const [value, setValue] = useState<string>();
  const isL2 = isL2Chain({ chainId: tx?.chainId });
  const canReplaceTransaction = canReplacePendingTransaction({ accountAddress, transaction: tx });
  const hasTransactionNonce = tx?.nonce !== undefined && tx?.nonce !== null;

  const getNewTransactionGasParams = useCallback(() => {
    const gasParams = parseGasParamsForTransaction(selectedGasFee);
    if (txType === GasFeeTypes.eip1559) {
      const rawMaxPriorityFeePerGas = (gasParams as TransactionGasParamAmounts).maxPriorityFeePerGas;
      const rawMaxFeePerGas = (gasParams as TransactionGasParamAmounts).maxFeePerGas;

      const maxPriorityFeePerGas = greaterThan(rawMaxPriorityFeePerGas, minMaxPriorityFeePerGas ?? 0)
        ? toHex(rawMaxPriorityFeePerGas)
        : toHex(minMaxPriorityFeePerGas ?? 0);

      const maxFeePerGas = greaterThan(rawMaxFeePerGas, minMaxFeePerGas ?? 0) ? toHex(rawMaxFeePerGas) : toHex(minMaxFeePerGas ?? 0);
      return { maxFeePerGas, maxPriorityFeePerGas };
    } else {
      const rawGasPrice = (gasParams as LegacyTransactionGasParamAmounts).gasPrice;
      return {
        gasPrice: greaterThan(rawGasPrice, minGasPrice ?? 0) ? toHex(rawGasPrice) : toHex(minGasPrice ?? 0),
      };
    }
  }, [txType, selectedGasFee, minMaxPriorityFeePerGas, minMaxFeePerGas, minGasPrice]);

  const cancelCommitTransactionHash = useCallback(() => {
    if (tx.from && tx.ensCommitRegistrationName) {
      useEnsRegistrationStore.getState().remove(tx.from, tx.ensCommitRegistrationName);
    }
  }, [tx.from, tx.ensCommitRegistrationName]);

  const handleCancellation = useCallback(async () => {
    const nonce = tx?.nonce;
    if (nonce === undefined || nonce === null) return;

    try {
      const newGasParams = getNewTransactionGasParams();
      const cancelTxPayload = {
        nonce,
        to: accountAddress,
        ...newGasParams,
      };
      const res = await sendTransaction({
        provider: currentProvider,
        transaction: cancelTxPayload,
      });

      if (tx.from && tx.ensCommitRegistrationName) {
        cancelCommitTransactionHash();
      }
      const updatedTx = { ...tx, nonce };
      // Update the hash on the copy of the original tx
      if (res?.result?.hash) {
        updatedTx.hash = res.result.hash;
      }
      updatedTx.status = TransactionStatus.pending;
      updatedTx.type = 'cancel';
      addNewTransaction({
        address: accountAddress,
        transaction: updatedTx,
        chainId: currentChainId,
      });
    } catch (e) {
      logger.error(new RainbowError(`[SpeedUpAndCancelSheet]: error submitting cancel tx: ${e}`));
    } finally {
      // if its a hardware wallet we need to close the hardware tx sheet
      if (isHardwareWallet) {
        goBack();
      }
      goBack();
    }
  }, [
    accountAddress,
    cancelCommitTransactionHash,
    currentChainId,
    currentProvider,
    getNewTransactionGasParams,
    goBack,
    isHardwareWallet,
    tx,
  ]);

  const handleCancellationWrapperFn = useCallback(async () => {
    if (!hasTransactionNonce) return;

    if (isHardwareWallet) {
      navigate(Routes.HARDWARE_WALLET_TX_NAVIGATOR, {
        submit: handleCancellation,
      });
    } else {
      handleCancellation();
    }
  }, [handleCancellation, hasTransactionNonce, isHardwareWallet, navigate]);

  const saveCommitTransactionHash = useCallback(
    (hash: string) => {
      if (tx.from && tx.ensCommitRegistrationName) {
        useEnsRegistrationStore.getState().update(tx.from, tx.ensCommitRegistrationName, { commitTransactionHash: hash });
      }
    },
    [tx.from, tx.ensCommitRegistrationName]
  );

  const handleSpeedUp = useCallback(async () => {
    const nonce = tx?.nonce;
    if (nonce === undefined || nonce === null) return;

    try {
      const newGasParams = getNewTransactionGasParams();
      const { txTo = tx.to } = tx;
      const fasterTxPayload = {
        data,
        gasLimit,
        nonce,
        to: txTo ?? undefined,
        value,
        ...newGasParams,
      };

      const res = await sendTransaction({
        provider: currentProvider,
        transaction: fasterTxPayload,
      });

      if (tx?.ensCommitRegistrationName && res?.result?.hash) {
        saveCommitTransactionHash(res.result.hash);
      }
      const updatedTx = { ...tx, nonce };
      // Update the hash on the copy of the original tx
      if (res?.result?.hash) {
        updatedTx.hash = res.result.hash;
      }
      updatedTx.status = TransactionStatus.pending;
      updatedTx.type = 'speed_up';

      addNewTransaction({
        address: accountAddress,
        transaction: updatedTx,
        chainId: currentChainId,
      });
    } catch (e) {
      logger.error(new RainbowError(`[SpeedUpAndCancelSheet]: error submitting speed up tx: ${e}`));
    } finally {
      // if its a hardware wallet we need to close the hardware tx sheet
      if (isHardwareWallet) {
        goBack();
      }
      goBack();
    }
  }, [
    accountAddress,
    currentChainId,
    currentProvider,
    data,
    gasLimit,
    getNewTransactionGasParams,
    goBack,
    isHardwareWallet,
    saveCommitTransactionHash,
    tx,
    value,
  ]);

  const handleSpeedUpWrapperFn = useCallback(async () => {
    if (!hasTransactionNonce) return;

    if (isHardwareWallet) {
      navigate(Routes.HARDWARE_WALLET_TX_NAVIGATOR, { submit: handleSpeedUp });
    } else {
      handleSpeedUp();
    }
  }, [handleSpeedUp, hasTransactionNonce, isHardwareWallet, navigate]);

  // Set the network
  useEffect(() => {
    setCurrentChainId(getSpeedUpChainId({ fallbackChainId: chainId, txChainId: tx?.chainId }));
  }, [chainId, tx.chainId]);

  // Set the provider
  useEffect(() => {
    if (currentChainId) {
      startPollingGasFees(currentChainId);
      const provider = getProvider({ chainId: currentChainId });
      logger.debug(`[SpeedUpAndCancelSheet]: using provider for network ${tx?.chainId}`);
      setCurrentProvider(provider);

      return () => {
        stopPollingGasFees();
      };
    }
  }, [currentChainId, startPollingGasFees, stopPollingGasFees, tx?.chainId]);

  // Update gas limit
  useEffect(() => {
    if (!speedUrgentSelected.current && !isEmpty(gasFeeParamsBySpeed) && gasLimit) {
      updateTxFee(gasLimit);
      // Always default to urgent
      updateGasFeeOption(gasUtils.URGENT);
      speedUrgentSelected.current = true;
    }
  }, [gasLimit, gasFeeParamsBySpeed, updateGasFeeOption, updateTxFee]);

  useEffect(() => {
    const init = async () => {
      if (currentChainId && currentProvider && !fetchedTx.current) {
        try {
          fetchedTx.current = true;

          if (tx.value) {
            setValue(toHex(tx?.value?.toString()));
          }

          // NOTE: If we don't have a supplied gas limit, we don't need to set it.
          if (tx?.gasLimit) {
            // The original limit can be too low now (e.g. 21000 for a transfer to a new account since Glamsterdam), so a
            // speed-up re-estimates the replacement and keeps the higher limit. A failed estimate keeps the original.
            // This effect can run before currentProvider switches from mainnet, so the estimate uses the tx's own chain.
            const { txTo = tx.to } = tx;
            const estimatedGasLimit =
              type === SPEED_UP
                ? await estimateGas(
                    {
                      data: tx.data,
                      from: tx.from ?? accountAddress,
                      to: txTo ?? undefined,
                      value: tx.value ? toHex(tx.value.toString()) : undefined,
                    },
                    getProvider({ chainId: getSpeedUpChainId({ fallbackChainId: chainId, txChainId: tx.chainId }) })
                  )
                : null;
            setGasLimit(toHex(getSpeedUpGasLimit(tx.gasLimit.toString(), estimatedGasLimit) ?? tx.gasLimit.toString()));
          }

          setReady(true);
          setData(tx?.data);
          if (!isL2) {
            setTxType(GasFeeTypes.eip1559);
            if (tx.maxPriorityFeePerGas) {
              const hexMaxPriorityFeePerGas = toHex(tx.maxPriorityFeePerGas.toString());
              setMinMaxPriorityFeePerGas(calcGasParamRetryValue(hexMaxPriorityFeePerGas));
            }
            if (tx.maxFeePerGas) {
              const hexMaxFeePerGas = toHex(tx.maxFeePerGas.toString());
              setMinMaxFeePerGas(calcGasParamRetryValue(hexMaxFeePerGas));
            }
          } else {
            setTxType(GasFeeTypes.legacy);
            if (tx.gasPrice) {
              const hexGasPrice = toHex(tx.gasPrice.toString());
              setMinGasPrice(calcGasParamRetryValue(hexGasPrice));
            }
          }
        } catch (e) {
          logger.error(new RainbowError(`[SpeedUpAndCancelSheet]: error fetching tx info: ${e}`), {
            data: {
              tx,
            },
          });

          // NOTE: We don't care about this for cancellations
          if (type === SPEED_UP) {
            Alert.alert(
              i18n.t(i18n.l.wallet.speed_up.unable_to_speed_up),
              i18n.t(i18n.l.wallet.speed_up.problem_while_fetching_transaction_data),
              [
                {
                  onPress: () => goBack(),
                },
              ]
            );
          } else {
            setReady(true);
          }
        }
      }
    };

    init();
  }, [accountAddress, chainId, currentChainId, currentProvider, goBack, isL2, tx, tx?.gasLimit, tx.hash, type, updateGasFeeOption]);

  useEffect(() => {
    if (!isEmpty(gasFeeParamsBySpeed) && !calculatingGasLimit.current) {
      calculatingGasLimit.current = true;
      if (greaterThan(minMaxPriorityFeePerGas ?? 0, gasFeeParamsBySpeed?.fast?.maxPriorityFeePerGas?.amount)) {
        dispatch(updateGasFeeForSpeed(gasUtils.FAST, (minMaxPriorityFeePerGas || 0).toString()));
      }
      const gasLimitForNewTx = type === CANCEL_TX ? ethUnits.basic_tx : (gasLimit ?? tx.gasLimit);
      updateTxFee(gasLimitForNewTx);
      calculatingGasLimit.current = false;
    }
  }, [dispatch, gasFeeParamsBySpeed, gasLimit, minMaxPriorityFeePerGas, tx, tx.gasLimit, type, updateTxFee]);

  const offset = useSharedValue(0);

  useEffect(() => {
    offset.value = withSpring(0, springConfig);
  }, [offset]);

  const sheetHeight =
    Platform.OS === 'ios' ? (type === CANCEL_TX ? 491 : 442) + safeAreaInsetValues.bottom : 850 + safeAreaInsetValues.bottom;

  const marginTop = Platform.OS === 'android' ? deviceHeight - sheetHeight + (type === CANCEL_TX ? 290 : 340) : null;

  const { colors, isDarkMode } = useTheme();

  const speeds = useMemo(() => {
    const defaultSpeeds: string[] = [URGENT];
    if (!isL2) {
      defaultSpeeds.push(CUSTOM);
    }
    return defaultSpeeds;
  }, [isL2]);

  const shouldHideReplacementSheet = !canReplaceTransaction || (type === SPEED_UP && tx.delegation);
  if (shouldHideReplacementSheet) {
    goBack();
    return null;
  }

  return (
    <SheetKeyboardAnimation as={AnimatedContainer} isKeyboardVisible={false} translateY={offset}>
      <ExtendedSheetBackground />
      <SlackSheet backgroundColor={colors.transparent} borderRadius={0} height={sheetHeight} hideHandle scrollEnabled={false}>
        <Column>
          <AnimatedSheet
            backgroundColor={colors.white}
            borderRadius={39}
            direction="column"
            marginTop={marginTop}
            paddingBottom={Platform.OS === 'android' ? 30 : 0}
          >
            <SheetHandleFixedToTop showBlur={false} />
            <Centered direction="column">
              {!ready ? (
                <Column align="center" backgroundColor={colors.white} height={300} justify="center" marginBottom={12} marginTop={30}>
                  <LoadingSpinner />
                </Column>
              ) : (
                <Fragment>
                  <Column marginBottom={12} marginTop={30}>
                    <Emoji name={type === CANCEL_TX ? 'skull_and_crossbones' : 'rocket'} size="biggest" />
                  </Column>
                  <Column marginBottom={12}>
                    <Text align="center" color={colors.dark} size="big" weight="heavy">
                      {title[type]}
                    </Text>
                  </Column>
                  <Column marginBottom={30} maxWidth={375} paddingHorizontal={42}>
                    <Text align="center" color={opacity(colors.blueGreyDark, 0.5)} lineHeight="looser" size="large" weight="regular">
                      {text[type]}
                    </Text>
                  </Column>
                  <Centered marginBottom={24}>
                    <Divider color={colors.rowDividerExtraLight} inset={[0, 143.5]} />
                  </Centered>
                  {type === CANCEL_TX && (
                    <Column marginBottom={Platform.OS === 'android' && 15}>
                      <SheetActionButtonRow ignorePaddingBottom ignorePaddingTop={Platform.OS === 'ios'}>
                        <SheetActionButton
                          color={colors.red}
                          disabled={!hasTransactionNonce}
                          label={`􀎽 ${i18n.t(i18n.l.button.attempt_cancellation)}`}
                          onPress={handleCancellationWrapperFn}
                          size="big"
                          weight="bold"
                        />
                      </SheetActionButtonRow>
                      <SheetActionButtonRow ignorePaddingBottom>
                        <SheetActionButton
                          color={colors.white}
                          label={i18n.t(i18n.l.button.close)}
                          onPress={goBack}
                          size="big"
                          textColor={opacity(colors.blueGreyDark, 0.8)}
                          weight="bold"
                        />
                      </SheetActionButtonRow>
                    </Column>
                  )}
                  {type === SPEED_UP && (
                    <SheetActionButtonRow ignorePaddingBottom={Platform.OS === 'ios'} ignorePaddingTop={Platform.OS === 'ios'}>
                      <SheetActionButton
                        color={colors.white}
                        label={i18n.t(i18n.l.button.cancel)}
                        onPress={goBack}
                        size="big"
                        textColor={opacity(colors.blueGreyDark, 0.8)}
                        weight="bold"
                      />
                      <SheetActionButton
                        color={accentColor || colors.appleBlue}
                        disabled={!hasTransactionNonce}
                        label={`􀎽 ${i18n.t(i18n.l.button.confirm)}`}
                        onPress={handleSpeedUpWrapperFn}
                        size="big"
                        weight="bold"
                      />
                    </SheetActionButtonRow>
                  )}
                  <GasSpeedButtonContainer>
                    <GasSpeedButton
                      asset={{ color: accentColor }}
                      chainId={currentChainId}
                      speeds={speeds}
                      theme={isDarkMode ? 'dark' : 'light'}
                    />
                  </GasSpeedButtonContainer>
                </Fragment>
              )}
            </Centered>
          </AnimatedSheet>
        </Column>
      </SlackSheet>
    </SheetKeyboardAnimation>
  );
}
