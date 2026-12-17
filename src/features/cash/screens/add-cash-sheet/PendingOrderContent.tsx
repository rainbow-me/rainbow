import React, { useCallback } from 'react';
import { StyleSheet } from 'react-native';

import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { AnimatedSpinner } from '@/components/animations/AnimatedSpinner';
import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { Box, Text, useForegroundColor } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { useTimestampReached } from '@/framework/ui/hooks/useTimestampReached';
import * as i18n from '@/languages';
import { RAINBOW_SUPPORT_URL } from '@/references/constants';
import { openInBrowser } from '@/utils/openInBrowser';

import { AccountAvatar } from './AccountAvatar';

const l = i18n.l.cash.add_cash_screen;

// Until then the spinner shows alone, so a quick settle doesn't flash copy in and out.
const PENDING_COPY_DELAY_MS = 30_000;

/** `showAvatar` is false when the current wallet may not be the one the order pays into. */
export function PendingOrderContent({ placedAt, showAvatar }: { placedAt: number; showAvatar: boolean }) {
  const blue = useForegroundColor('blue');
  const showCopy = useTimestampReached(placedAt + PENDING_COPY_DELAY_MS);

  const handleContactSupport = useCallback(() => {
    openInBrowser(RAINBOW_SUPPORT_URL);
  }, []);

  return (
    <Box as={Animated.View} entering={FadeIn.duration(160)} exiting={FadeOut.duration(160)} testID="add-cash-pending">
      <Box
        accessibilityElementsHidden={!showAvatar}
        importantForAccessibility={showAvatar ? 'auto' : 'no-hide-descendants'}
        paddingHorizontal="24px"
        paddingTop="28px"
        style={showAvatar ? undefined : styles.hidden}
      >
        <AccountAvatar />
      </Box>
      <Box alignItems="center" gap={23} paddingHorizontal={{ custom: 40 }} paddingTop="44px">
        <Box
          accessibilityLabel={i18n.t(l.pending_title)}
          accessible
          alignItems="center"
          height={{ custom: 64 }}
          justifyContent="center"
          width={{ custom: 64 }}
        >
          <AnimatedSpinner color={blue} isLoading size={60} />
          <Box
            alignItems="center"
            justifyContent="center"
            style={[styles.icon, { backgroundColor: blue, borderColor: opacity(blue, 0.4), shadowColor: blue }]}
          >
            <Text align="center" color="white" size="26pt" style={styles.iconGlyph} weight="black">
              {'$'}
            </Text>
          </Box>
        </Box>
        {showCopy ? (
          <Box alignItems="center" as={Animated.View} entering={FadeIn.duration(160)} gap={20}>
            <Text align="center" color="label" size="26pt" weight="heavy">
              {i18n.t(l.pending_title)}
            </Text>
            <Text align="center" color="labelQuaternary" size="17pt" weight="bold">
              {i18n.t(l.pending_description)}
            </Text>
          </Box>
        ) : null}
      </Box>
      <Box alignItems="center" paddingBottom="44px" paddingTop="44px">
        <ButtonPressAnimation onPress={handleContactSupport} scaleTo={0.92} testID="cash-deposit-add-cash-contact-support">
          <Text align="center" color="blue" size="17pt" weight="heavy">
            {i18n.t(l.contact_support)}
          </Text>
        </ButtonPressAnimation>
      </Box>
    </Box>
  );
}

const styles = StyleSheet.create({
  hidden: {
    opacity: 0,
  },
  icon: {
    borderRadius: 26,
    borderWidth: 1.33,
    height: 52,
    left: 6,
    position: 'absolute',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    top: 6,
    width: 52,
  },
  iconGlyph: {
    transform: [{ rotate: '-4.7deg' }],
  },
});
