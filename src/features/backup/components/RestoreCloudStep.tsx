import React, { useCallback, useEffect, useRef, useState } from 'react';
import { InteractionManager, Platform, type TextInput } from 'react-native';

import { useRoute, type RouteProp } from '@react-navigation/native';
import { isEmpty } from 'lodash';
import { type Source } from 'react-native-fast-image';

import WalletAndBackup from '@/assets/WalletsAndBackup.png';
import { RainbowButton } from '@/components/buttons';
import { RainbowButtonTypes } from '@/components/buttons/rainbow-button/RainbowButtonTypes';
import { PasswordField } from '@/components/fields';
import { ImgixImage } from '@/components/images';
import { Text } from '@/components/text';
import { Box, Inset, Stack } from '@/design-system';
import { opacity } from '@/design-system/utils/opacity';
import { normalizeAndroidBackupFilename } from '@/features/backup/backupFile';
import styled from '@/framework/ui/styled-thing';
import { isCloudBackupPasswordValid } from '@/handlers/cloudBackup';
import { WrappedAlert as Alert } from '@/helpers/alert';
import { WalletLoadingStates } from '@/helpers/walletLoadingStates';
import useDimensions from '@/hooks/useDimensions';
import * as i18n from '@/languages';
import { logger } from '@/logger';
import { sharedCoolModalTopOffset } from '@/navigation/config';
import Navigation, { useNavigation } from '@/navigation/Navigation';
import { navigateAfterOnboarding } from '@/navigation/onboardingNavigation';
import Routes from '@/navigation/routesNames';
import { type RootStackParamList } from '@/navigation/types';
import { walletLoadingStore } from '@/state/walletLoading/walletLoading';
import { updateWalletsBackedUpState } from '@/state/wallets/updateWalletsBackedUpState';
import { getWallets, loadWallets } from '@/state/wallets/walletsStore';
import { padding } from '@/styles';
import { useTheme, type ThemeContextProps } from '@/theme/ThemeContext';
import { cloudPlatform } from '@/utils/platform';

import { getLocalBackupPassword, restoreCloudBackup, RestoreCloudBackupResultStates, saveLocalBackupPassword } from '../backup';
import { backupsStore } from '../stores/backupsStore';

type ComponentProps = {
  theme: ThemeContextProps;
  color: ThemeContextProps['colors'][keyof ThemeContextProps['colors']];
};

const Title = styled(Text).attrs({
  size: 'big',
  weight: 'heavy',
})({
  ...padding.object(12, 0, 0),
});

const DescriptionText = styled(Text).attrs(({ theme: { colors }, color }: ComponentProps) => ({
  align: 'left',
  color: color || opacity(colors.blueGreyDark, 0.5),
  lineHeight: 'looser',
  size: 'lmedium',
  weight: 'medium',
}))({});

const ButtonText = styled(Text).attrs(({ theme: { colors }, color }: ComponentProps) => ({
  align: 'center',
  letterSpacing: 'rounded',
  color: color || opacity(colors.blueGreyDark, 0.5),
  size: 'larger',
  weight: 'heavy',
  numberOfLines: 1,
}))({});

const Masthead = styled(Box).attrs({
  direction: 'column',
})({
  ...padding.object(0, 0, 16),
  gap: 8,
  flexShrink: 0,
});

export function RestoreCloudStep() {
  const { params } = useRoute<RouteProp<RootStackParamList, typeof Routes.BACKUP_SHEET>>();
  const password = backupsStore(state => state.password);
  const loadingState = walletLoadingStore(state => state.loadingState);

  const { selectedBackup } = params;
  const { isDarkMode } = useTheme();
  const { canGoBack, goBack } = useNavigation();

  const onRestoreSuccess = useCallback(() => {
    while (canGoBack()) {
      goBack();
    }
  }, [canGoBack, goBack]);

  const { width: deviceWidth, height: deviceHeight } = useDimensions();
  const [validPassword, setValidPassword] = useState(false);
  const [incorrectPassword, setIncorrectPassword] = useState(false);
  const passwordRef = useRef<TextInput | null>(null);

  useEffect(() => {
    const fetchPasswordIfPossible = async () => {
      const pwd = await getLocalBackupPassword(undefined);
      if (pwd) {
        backupsStore.getState().setStoredPassword(pwd);
        backupsStore.getState().setPassword(pwd);
      }
    };
    fetchPasswordIfPossible();
  }, []);

  useEffect(() => {
    let passwordIsValid = false;
    if (isCloudBackupPasswordValid(password)) {
      passwordIsValid = true;
    }

    setValidPassword(passwordIsValid);
  }, [incorrectPassword, password]);

  const onPasswordChange = useCallback(({ nativeEvent: { text: inputText } }: { nativeEvent: { text: string } }) => {
    backupsStore.getState().setPassword(inputText);
    setIncorrectPassword(false);
  }, []);

  const onSubmit = useCallback(async () => {
    // NOTE: Localizing password to prevent an empty string from being saved if we re-render
    const pwd = password.trim();
    let filename = selectedBackup?.name;

    const loadedWallets = await loadWallets();
    // Single-wallet backups may be newer in the store than in the keychain.
    const prevWalletsState = getWallets();

    try {
      if (!filename) {
        throw new Error('No backup file selected');
      }

      walletLoadingStore.setState({
        loadingState: WalletLoadingStates.RESTORING_WALLET,
      });
      const status = await restoreCloudBackup({
        password: pwd,
        backupFilename: filename,
      });
      if (status === RestoreCloudBackupResultStates.success) {
        // Store it in the keychain in case it was missing
        if (backupsStore.getState().storedPassword !== pwd) {
          await saveLocalBackupPassword(pwd);
        }

        // Reset the storedPassword state for next restoration process
        if (backupsStore.getState().storedPassword) {
          backupsStore.getState().setStoredPassword('');
        }

        InteractionManager.runAfterInteractions(async () => {
          if (Platform.OS === 'android' && filename) {
            filename = normalizeAndroidBackupFilename(filename);
          }

          logger.debug('[RestoreCloudStep]: Done updating backup state');
          await updateWalletsBackedUpState({ filename, prevWalletsState });
        });

        onRestoreSuccess();
        backupsStore.getState().setPassword('');
        if (isEmpty(loadedWallets)) {
          await navigateAfterOnboarding();
        } else {
          Navigation.handleAction(Routes.WALLET_SCREEN);
        }
      } else {
        switch (status) {
          case RestoreCloudBackupResultStates.incorrectPassword:
            setIncorrectPassword(true);
            break;
          case RestoreCloudBackupResultStates.incorrectPinCode:
            Alert.alert(i18n.t(i18n.l.back_up.restore_cloud.incorrect_pin_code));
            break;
          default:
            Alert.alert(i18n.t(i18n.l.back_up.restore_cloud.error_while_restoring));
            break;
        }
      }
    } catch (e) {
      Alert.alert(i18n.t(i18n.l.back_up.restore_cloud.error_while_restoring));
    } finally {
      walletLoadingStore.setState({
        loadingState: null,
      });
    }
  }, [password, selectedBackup?.name, onRestoreSuccess]);

  const onPasswordSubmit = useCallback(() => {
    validPassword && onSubmit();
  }, [onSubmit, validPassword]);

  return (
    <Box height={{ custom: deviceHeight - sharedCoolModalTopOffset - 48 }}>
      <Inset horizontal={'24px'}>
        <Stack alignHorizontal="left" space="8px">
          <Masthead>
            <Box
              as={ImgixImage}
              borderRadius={72 / 2}
              height={{ custom: 72 }}
              marginLeft={{ custom: -12 }}
              marginRight={{ custom: -12 }}
              marginTop={{ custom: 8 }}
              marginBottom={{ custom: -24 }}
              source={WalletAndBackup as Source}
              width={{ custom: 72 }}
              size={72}
            />
            <Stack space="4px">
              <Title>{i18n.t(i18n.l.back_up.cloud.password.enter_backup_password)}</Title>
              <DescriptionText>{i18n.t(i18n.l.back_up.cloud.password.to_restore_from_backup)}</DescriptionText>
            </Stack>
          </Masthead>
          <Box gap={12}>
            <PasswordField
              autoFocus
              editable={!loadingState}
              isInvalid={incorrectPassword}
              onChange={onPasswordChange}
              onSubmitEditing={onPasswordSubmit}
              password={password}
              placeholder={i18n.t(i18n.l.back_up.restore_cloud.backup_password_placeholder)}
              ref={passwordRef}
              returnKeyType="next"
            />
          </Box>
        </Stack>

        <Box paddingTop="16px" justifyContent="flex-start">
          {validPassword && (
            <RainbowButton
              height={46}
              width={deviceWidth - 48}
              disabled={!validPassword || !!loadingState}
              type={RainbowButtonTypes.backup}
              label={
                loadingState
                  ? `${i18n.t(i18n.l.back_up.cloud.restoration_in_progress)}`
                  : `􀎽 ${i18n.t(i18n.l.back_up.cloud.restore_from_platform, {
                      cloudPlatformName: cloudPlatform,
                    })}`
              }
              onPress={onSubmit}
            />
          )}

          {!validPassword && (
            <Box
              borderRadius={99}
              alignItems="center"
              justifyContent="center"
              style={{ borderWidth: 1, borderColor: isDarkMode ? 'rgba(245, 248, 255, 0.04)' : 'rgba(9, 17, 31, 0.04)' }}
              height={{ custom: 46 }}
              width="full"
            >
              <ButtonText>
                {`􀎽 ${i18n.t(i18n.l.back_up.cloud.restore_from_platform, {
                  cloudPlatformName: cloudPlatform,
                })}`}
              </ButtonText>
            </Box>
          )}
        </Box>
      </Inset>
    </Box>
  );
}
