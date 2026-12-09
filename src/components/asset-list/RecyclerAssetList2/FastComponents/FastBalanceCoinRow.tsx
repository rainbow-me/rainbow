import React, { useCallback, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import CoinIconIndicator from '@/components/coin-icon/CoinIconIndicator';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import { Icon } from '@/components/icons';
import { LiveTokenText } from '@/components/live-token-text/LiveTokenText';
import { Text } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { type ParsedAddressAsset } from '@/entities/tokens';
import type { NativeCurrencyKey } from '@/features/currency/types';
import { convertAmountToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import { ChainId } from '@/features/network/types/backendNetworks';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { selectSolanaBalance, useSolanaWalletBalances } from '@/features/solana/data/solanaBalancesStore';
import { formatLiquidityCappedBalance } from '@/features/token/ui/utils/formatLiquidityCappedBalance';
import { memoizeLast } from '@/framework/core/utils/memoizeLast';
import { convertAmountToBalanceDisplay, toSignificantDigits } from '@/helpers/utilities';
import useAccountAsset from '@/hooks/useAccountAsset';
import { useCoinListFinishEditingOptions } from '@/hooks/useCoinListEditOptions';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { select24hChange } from '@/state/liveTokens/selectors';
import { type TokenData } from '@/state/liveTokens/types';
import { borders, colors, padding, shadow } from '@/styles';
import { shallowEqual } from '@/worklets/comparisons';

import { type ExtendedState } from '../core/RawRecyclerList';

interface CoinCheckButtonProps {
  isHidden: boolean;
  isPinned: boolean;
  onPress: () => void;
  uniqueId: string;
  theme: any;
}

const CoinCheckButton = React.memo(function CoinCheckButton({ isHidden, isPinned, onPress, uniqueId, theme }: CoinCheckButtonProps) {
  const { selectedItems } = useCoinListFinishEditingOptions();
  const selected = selectedItems.includes(uniqueId);

  const showOutline = !(isHidden || isPinned);
  const coinIconPlaceholder = !selected && (isHidden || isPinned);

  const checkmarkBackgroundDynamicStyle = {
    ...shadow.buildAsObject(0, 4, 12, theme.isDarkMode ? colors.shadow : colors.appleBlue, 0.4),
  };

  return (
    <View style={sx.checkboxContainer}>
      <ButtonPressAnimation onPress={onPress}>
        <View style={sx.checkboxInnerContainer}>
          {showOutline && <View style={[sx.circleOutline, { borderColor: opacity(colors.blueGreyDark, 0.12) }]} />}

          {coinIconPlaceholder && <CoinIconIndicator isPinned={isPinned} style={sx.coinIconIndicator} theme={theme} />}

          {selected && (
            <View style={[sx.checkmarkBackground, checkmarkBackgroundDynamicStyle]}>
              <Icon color="white" name="checkmark" />
            </View>
          )}
        </View>
      </ButtonPressAnimation>
    </View>
  );
});

function formatPercentageString(percentString?: string) {
  if (!percentString) return '0.00%';
  const formatted = percentString.split('-').join('- ');
  return formatted.endsWith('%') ? formatted : `${formatted}%`;
}

function formatPercentChange(percentChange: string | undefined) {
  if (!percentChange) return '-';
  return formatPercentageString(toSignificantDigits({ value: percentChange, minDecimalPlaces: 2, minRepresentable: 0.01 }));
}

interface MemoizedBalanceCoinRowProps {
  uniqueId: string;
  isSolana: boolean;
  nativeCurrency: NativeCurrencyKey;
  theme: any;
  nativeCurrencySymbol: string;
  isHidden: boolean;
  maybeCallback: React.RefObject<null | (() => void)>;
}

function useBalanceCoinRowAsset(uniqueId: string, nativeCurrency: NativeCurrencyKey, isSolana: boolean) {
  const evmAsset = useAccountAsset(isSolana ? undefined : uniqueId, nativeCurrency);
  const solanaBalance = useSolanaWalletBalances(state => (isSolana ? selectSolanaBalance(state, uniqueId) : undefined), shallowEqual);
  if (!isSolana) return evmAsset;
  if (!solanaBalance) return undefined;
  return {
    chainId: SOLANA_CHAIN_ID,
    name: solanaBalance.name,
    symbol: solanaBalance.symbol,
    icon_url: solanaBalance.iconUrl,
    balance: { amount: solanaBalance.amount, display: convertAmountToBalanceDisplay(solanaBalance.amount, solanaBalance) },
    native: {
      balance: { display: convertAmountToNativeDisplay(solanaBalance.value ?? '0', nativeCurrency) },
      change: solanaBalance.relativeChange24h?.toString(),
    },
  };
}

const MemoizedBalanceCoinRow = React.memo(function BalanceCoinRow({
  uniqueId,
  nativeCurrency,
  isSolana,
  maybeCallback,
  theme,
  nativeCurrencySymbol,
  isHidden,
}: MemoizedBalanceCoinRowProps) {
  const item = useBalanceCoinRowAsset(uniqueId, nativeCurrency, isSolana);
  const onPress = useCallback(() => {
    if (maybeCallback.current) maybeCallback.current();
    // shortcut: normal Solana taps wait for the expanded sheet; editing uses the shared callback.
    else if (item && 'address' in item)
      Navigation.handleAction(Routes.EXPANDED_ASSET_SHEET_V2, { asset: item, address: item.address, chainId: item.chainId });
  }, [item, maybeCallback]);
  if (isSolana && !item) return null;
  return (
    <BalanceCoinRowContent
      uniqueId={uniqueId}
      nativeCurrency={nativeCurrency}
      theme={theme}
      nativeCurrencySymbol={nativeCurrencySymbol}
      isHidden={isHidden}
      item={item}
      onPress={onPress}
    />
  );
});

type BalanceCoinRowAsset = Pick<
  ParsedAddressAsset,
  'chainId' | 'icon_url' | 'colors' | 'balance' | 'native' | 'price' | 'underlyingStock'
> & {
  name?: string;
  symbol?: string;
};

const BalanceCoinRowContent = React.memo(function BalanceCoinRowContent({
  uniqueId,
  nativeCurrency,
  theme,
  nativeCurrencySymbol,
  isHidden,
  item,
  onPress,
}: Omit<MemoizedBalanceCoinRowProps, 'maybeCallback' | 'isSolana'> & {
  item: BalanceCoinRowAsset | undefined;
  onPress: () => void;
}) {
  const nativeBalanceDisplay = item?.balance?.display ?? '';
  const chainId = item?.chainId || ChainId.mainnet;
  const tokenBalanceAmount = item?.balance?.amount ?? '0';
  const percentChange = item?.native?.change?.replace('%', '');
  const priceUpdatedAt = item?.price?.changed_at ?? 0;
  const tokenBalanceSelector = useMemo(
    () =>
      memoizeLast((token: TokenData) => {
        const result = formatLiquidityCappedBalance(token, tokenBalanceAmount, nativeCurrency);
        return `${result.isCapped ? '~' : ''}${result.balance}`;
      }),
    [nativeCurrency, tokenBalanceAmount]
  );

  return (
    <View style={sx.flex} testID={'fast-coin-info'}>
      <ButtonPressAnimation onPress={onPress} scaleTo={0.96} testID={`balance-coin-row-${item?.name}`}>
        <View style={[sx.container]}>
          <View style={sx.iconContainer}>
            <RainbowCoinIcon
              icon={item?.underlyingStock?.iconUrl ?? item?.icon_url}
              chainId={chainId}
              symbol={item?.symbol || ''}
              color={item?.colors?.primary || item?.colors?.fallback || undefined}
            />
          </View>

          <View style={[sx.innerContainer, isHidden && sx.hiddenRow]}>
            <View style={sx.row}>
              <View style={sx.textWrapper}>
                <Text numberOfLines={1} color="primary (Deprecated)" size="16px / 22px (Deprecated)" weight="semibold">
                  {item?.underlyingStock?.name ?? item?.name}
                </Text>
              </View>
              <LiveTokenText
                autoSubscribe={false}
                selector={tokenBalanceSelector}
                tokenId={uniqueId}
                // Because we need to this update if the balance changes regardless of if the price is newer, we set this to 0
                fallbackUpdatedAt={0}
                fallback={item?.native?.balance?.display ?? `${nativeCurrencySymbol}0.00`}
                color={{ custom: theme.colors.dark }}
                size={'16px / 22px (Deprecated)'}
                weight="bold"
                align="right"
                testID={`balance-coin-row-value-${item?.name}`}
              />
            </View>

            <View style={[sx.row, sx.bottom]}>
              <View style={sx.textWrapper}>
                <Text color={{ custom: theme.colors.blueGreyDark50 }} numberOfLines={1} size="14px / 19px (Deprecated)" weight="bold">
                  {nativeBalanceDisplay}
                </Text>
              </View>
              <LiveTokenText
                autoSubscribe={false}
                selector={select24hChange}
                format={formatPercentChange}
                tokenId={uniqueId}
                fallbackUpdatedAt={priceUpdatedAt}
                fallback={formatPercentChange(percentChange)}
                priceChangeColors={{
                  positive: theme.colors.green,
                  negative: theme.colors.blueGreyDark50,
                  neutral: theme.colors.blueGreyDark50,
                }}
                color={'label'}
                size="14px / 19px (Deprecated)"
                weight="bold"
                align="right"
              />
            </View>
          </View>
        </View>
      </ButtonPressAnimation>
    </View>
  );
});

MemoizedBalanceCoinRow.displayName = 'MemoizedBalanceCoinRow';

export default React.memo(function BalanceCoinRow({
  uniqueId,
  extendedState,
  isSolana = false,
}: {
  uniqueId: string;
  extendedState: ExtendedState;
  isSolana?: boolean;
}) {
  const { theme, nativeCurrencySymbol, nativeCurrency, hiddenAssets, pinnedCoins, toggleSelectedCoin, isCoinListEdited } = extendedState;

  const onPress = useCallback(() => {
    toggleSelectedCoin(uniqueId);
  }, [uniqueId, toggleSelectedCoin]);

  // HACK to make sure we don't rerender MemoizedBalanceCoinRow
  // when isCoinListEdited === true and we need to change onPress callback
  const maybeCallback = useRef<null | (() => void)>(null);
  maybeCallback.current = isCoinListEdited ? onPress : null;

  const isHidden = hiddenAssets.has(uniqueId);
  const isPinned = pinnedCoins[uniqueId];

  return (
    <View style={[sx.rootContainer, !isCoinListEdited && sx.nonEditMode]}>
      {isCoinListEdited && <CoinCheckButton isHidden={isHidden} isPinned={isPinned} onPress={onPress} theme={theme} uniqueId={uniqueId} />}

      <MemoizedBalanceCoinRow
        isSolana={isSolana}
        isHidden={isHidden}
        maybeCallback={maybeCallback}
        nativeCurrency={nativeCurrency}
        nativeCurrencySymbol={nativeCurrencySymbol}
        theme={theme}
        uniqueId={uniqueId}
      />
    </View>
  );
});

const sx = StyleSheet.create({
  bottom: {
    marginTop: 10,
  },
  iconContainer: {
    elevation: 6,
    height: 59,
    overflow: 'visible',
    paddingTop: 9,
  },
  checkboxContainer: {
    alignSelf: 'center',
    marginRight: -4,
    width: 51,
  },
  checkboxInnerContainer: {
    alignContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    height: 40,
    justifyContent: 'center',
    width: 51,
  },
  checkmarkBackground: {
    ...borders.buildCircleAsObject(22),
    ...padding.object(4.5),
    backgroundColor: colors.appleBlue,
    left: 19,
    position: 'absolute',
  },
  circleOutline: {
    ...borders.buildCircleAsObject(22),
    borderWidth: 1.5,
    left: 19,
    position: 'absolute',
  },
  coinIconIndicator: {
    left: 19,
    position: 'absolute',
  },
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    marginRight: 19,
    overflow: 'visible',
    paddingLeft: 9,
  },
  flex: {
    flex: 1,
  },
  hiddenRow: {
    opacity: 0.4,
  },
  innerContainer: {
    flex: 1,
    marginBottom: 1,
    marginLeft: 10,
  },
  nonEditMode: {
    paddingLeft: 10,
  },
  rootContainer: {
    flex: 1,
    flexDirection: 'row',
    overflow: 'visible',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  textWrapper: {
    flex: 1,
    paddingRight: 19,
  },
});
