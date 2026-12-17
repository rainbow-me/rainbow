import React from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';

import Animated, { useDerivedValue } from 'react-native-reanimated';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { ContactAvatar } from '@/components/contacts';
import ImageAvatar from '@/components/contacts/ImageAvatar';
import { Navbar } from '@/components/navbar/Navbar';
import { AnimatedText, Bleed, Box, globalColors, Inset, useColorMode } from '@/design-system';
import * as i18n from '@/languages';
import { useNavigation } from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { useAccountProfileInfo } from '@/state/wallets/walletsStore';
import safeAreaInsetValues from '@/utils/safeAreaInsetValues';

import { useSwapContext } from '../providers/swap-context';
import { useSwapScreenComponents } from '../providers/swap-screen-context';

const SWAP_TITLE_LABEL = i18n.t(i18n.l.swap.modal_types.swap);
const BRIDGE_TITLE_LABEL = i18n.t(i18n.l.swap.modal_types.bridge);

export function SwapNavbar() {
  const { AnimatedSwapStyles, swapInfo } = useSwapContext();
  const { NavbarAccessory } = useSwapScreenComponents();
  const title = useDerivedValue(() => (swapInfo.value.isBridging ? BRIDGE_TITLE_LABEL : SWAP_TITLE_LABEL));
  return (
    <SwapNavbarView
      title={title}
      style={AnimatedSwapStyles.focusedSearchStyle}
      rightComponent={NavbarAccessory ? <NavbarAccessory /> : undefined}
    />
  );
}

export function SwapNavbarView({
  title,
  style,
  rightComponent,
}: {
  title: import('react-native-reanimated').DerivedValue<string>;
  style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
  rightComponent?: React.ReactElement;
}) {
  const { accountSymbol, accountColor, accountImage } = useAccountProfileInfo();
  const { isDarkMode } = useColorMode();
  const { navigate, goBack } = useNavigation();

  const onChangeWallet = React.useCallback(() => {
    navigate(Routes.CHANGE_WALLET_SHEET);
  }, [navigate]);

  return (
    <Box as={Animated.View} pointerEvents="box-none" position="absolute" style={style} top={{ custom: 0 }} width="full">
      {Platform.OS === 'android' ? <Pressable onPress={goBack} style={[StyleSheet.absoluteFillObject]} /> : null}
      <Box
        borderRadius={5}
        height={{ custom: 5 }}
        marginBottom={{ custom: 4 }}
        style={{
          alignSelf: 'center',
          backgroundColor: isDarkMode ? globalColors.white50 : 'rgba(9, 17, 31, 0.28)',
        }}
        top={{ custom: safeAreaInsetValues.top + 6 }}
        width={{ custom: 36 }}
      />
      <Navbar
        hasStatusBarInset
        leftComponent={
          <Bleed space="10px">
            <ButtonPressAnimation onPress={onChangeWallet} scaleTo={0.8} style={{ padding: 10 }}>
              {accountImage ? (
                <ImageAvatar image={accountImage} marginRight={10} size="header" />
              ) : (
                <ContactAvatar color={accountColor} marginRight={10} size="small" value={accountSymbol} />
              )}
            </ButtonPressAnimation>
          </Bleed>
        }
        rightComponent={rightComponent}
        titleComponent={
          <Inset bottom={{ custom: Platform.OS === 'ios' ? 5.5 : 14 }}>
            <AnimatedText align="center" color="label" size="20pt" weight="heavy">
              {title}
            </AnimatedText>
          </Inset>
        }
      />
    </Box>
  );
}
