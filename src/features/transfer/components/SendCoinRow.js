import React from 'react';
import { Platform, TouchableWithoutFeedback } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import RainbowCoinIcon from '@/components/coin-icon/RainbowCoinIcon';
import CoinName from '@/components/coin-row/CoinName';
import CoinRow from '@/components/coin-row/CoinRow';
import { Text } from '@/components/text';
import { opacity } from '@/design-system/utils/opacity';
import styled from '@/framework/ui/styled-thing';
import { isL2Chain } from '@/handlers/web3';
import useColorForAsset from '@/hooks/useColorForAsset';
import { padding } from '@/styles';
import { useTheme } from '@/theme/ThemeContext';
import { deviceUtils } from '@/utils/deviceUtils';

const isSmallPhone = deviceUtils.dimensions.height <= 667;
const isTinyPhone = deviceUtils.dimensions.height <= 568;
const selectedHeight = isTinyPhone ? 50 : isSmallPhone ? 64 : 70;

const containerStyles = {
  paddingTop: Platform.OS === 'android' ? 9 : 19,
};

const NativeAmountBubble = styled(LinearGradient).attrs(({ theme: { colors } }) => ({
  colors: colors.gradients.lighterGrey,
  end: { x: 0.5, y: 1 },
  start: { x: 0, y: 0 },
}))({
  borderRadius: 15,
  height: 30,
});

const NativeAmountBubbleText = styled(Text).attrs(({ theme: { colors } }) => ({
  align: 'center',
  color: opacity(colors.blueGreyDark, 0.6),
  letterSpacing: 'roundedTight',
  size: 'lmedium',
  weight: 'bold',
}))(padding.object(4.5, 10, 6.5));

const BottomRow = ({ balance, native, nativeCurrencySymbol, selected, showNativeValue }) => {
  const { colors } = useTheme();
  const fiatValue = native?.balance?.display ?? `${nativeCurrencySymbol}0.00`;

  return (
    <Text
      color={selected ? opacity(colors.blueGreyDark, 0.6) : opacity(colors.blueGreyDark, 0.5)}
      letterSpacing="roundedMedium"
      numberOfLines={1}
      size="smedium"
      weight={selected ? 'bold' : 'regular'}
    >
      {showNativeValue
        ? `${fiatValue} available`
        : balance?.display
          ? `${balance?.display}${selected ? ' available' : ''}`
          : 'Fetching balances...'}
    </Text>
  );
};

const TopRow = ({ item, name, selected }) => {
  const { colors } = useTheme();
  const colorForAsset = useColorForAsset(item);

  return (
    <CoinName
      color={selected ? colorForAsset || colors.dark : colors.dark}
      size={selected ? 'large' : 'lmedium'}
      weight={selected ? 'bold' : 'regular'}
    >
      {name}
    </CoinName>
  );
};

export const SendCoinRow = ({ children, disablePressAnimation, item, onPress, rowHeight, selected, showNativeValue, testID, ...props }) => {
  const theme = useTheme();
  const fiatValue = item?.native?.balance?.display;
  const chopCents = fiatValue && fiatValue.split('.')[0].replace(/\D/g, '') > 100;
  // TODO i18n: relying on dots and commas for currency separator does not
  // scale to other locales than US-en.
  const fiatValueFormatted = !!fiatValue && chopCents ? fiatValue.replace(/\.\d+/, '') : fiatValue;

  const Wrapper = disablePressAnimation ? TouchableWithoutFeedback : ButtonPressAnimation;
  // The last list row passes its asset spread into props without `item`
  const underlyingStock = item?.underlyingStock ?? props.underlyingStock;

  const isL2 = useMemo(() => isL2Chain({ chainId: item?.chainId }), [item?.chainId]);

  const containerSelectedStyles = {
    height: selectedHeight,
    ...(isTinyPhone
      ? padding.object(10, 0, 0)
      : isSmallPhone
        ? padding.object(12, 12, 12, isL2 ? 17 : 12)
        : padding.object(15, 15, 15, isL2 ? 19 : 15)),
  };

  return (
    <Wrapper height={rowHeight} onPress={onPress} scaleTo={0.96}>
      <CoinRow
        {...item}
        {...props}
        mainnetAddress={item?.mainnet_address}
        name={underlyingStock?.name ?? props.name ?? item?.name}
        icon={underlyingStock?.iconUrl ?? item?.icon_url}
        colors={item?.colors}
        bottomRowRender={BottomRow}
        containerStyles={selected ? containerSelectedStyles : containerStyles}
        coinIconRender={RainbowCoinIcon}
        isHidden={false}
        item={item}
        selected={selected}
        showNativeValue={showNativeValue}
        testID={testID}
        topRowRender={TopRow}
        theme={theme}
      >
        {selected || !fiatValue ? (
          children
        ) : (
          <NativeAmountBubble>
            <NativeAmountBubbleText>{fiatValueFormatted}</NativeAmountBubbleText>
          </NativeAmountBubble>
        )}
      </CoinRow>
    </Wrapper>
  );
};

SendCoinRow.displayName = 'SendCoinRow';
SendCoinRow.selectedHeight = selectedHeight;
