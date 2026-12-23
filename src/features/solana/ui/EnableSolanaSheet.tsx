import React, { memo, useEffect } from 'react';

import { PanelSheet } from '@/components/PanelSheet/PanelSheet';
import { Box, Text } from '@/design-system';
import { formatAddressForDisplay } from '@/features/address/core/formatAddress';
import { CashActionButton } from '@/features/cash/components/CashActionButton';
import { ChainImage } from '@/features/network/components/ChainImage';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { useSolanaEnablement } from '@/features/solana/hooks/useSolanaEnablement';
import { useHardwareBackOnFocus } from '@/framework/ui/hooks/useHardwareBack';
import * as i18n from '@/languages';
import { useNavigation } from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';

const l = i18n.l.enable_solana_sheet;

export const EnableSolanaSheet = memo(function EnableSolanaSheet() {
  const { goBack, replace, setOptions } = useNavigation();
  const { address, enable, status } = useSolanaEnablement();
  const isInProgress = status === 'inProgress';

  // Keep the sheet open during setup so its result is always shown.
  useEffect(() => {
    setOptions({ allowsDragToDismiss: !isInProgress, enablePanDownToClose: !isInProgress });
  }, [isInProgress, setOptions]);
  // Only while focused, so Back still cancels the Android PIN screen that opens above this sheet.
  useHardwareBackOnFocus(() => true, !isInProgress);

  const content = (() => {
    switch (status) {
      case 'enabled':
        return {
          title: i18n.t(l.enabled_title),
          description: i18n.t(l.enabled_description, { address: formatAddressForDisplay(address, 4, 4) }),
          primary: { label: i18n.t(l.done), onPress: goBack },
        };
      case 'unsupported':
        return {
          title: i18n.t(l.unsupported_title),
          description: i18n.t(l.unsupported_description),
          primary: {
            label: i18n.t(l.add_wallet),
            onPress: () => replace(Routes.ADD_WALLET_NAVIGATOR, { flowContext: 'in_app', isFirstWallet: false }),
          },
          dismissLabel: i18n.t(l.close),
        };
      case 'failed':
        return {
          title: i18n.t(l.error_title),
          description: i18n.t(l.error_description),
          primary: { label: i18n.t(l.retry), onPress: enable },
          dismissLabel: i18n.t(l.not_now),
        };
      default:
        return {
          title: i18n.t(l.title),
          description: i18n.t(l.description),
          primary: { label: i18n.t(l.confirm), onPress: enable },
          dismissLabel: i18n.t(l.not_now),
        };
    }
  })();

  return (
    <PanelSheet showTapToDismiss={!isInProgress}>
      <Box gap={32} paddingBottom="20px" paddingHorizontal="20px" paddingTop="52px" testID={`enable-solana-sheet-${status}`}>
        <Box gap={24} paddingHorizontal="12px">
          <ChainImage chainId={SOLANA_CHAIN_ID} position="relative" size={44} />
          <Text color="label" size="26pt" weight="heavy">
            {content.title}
          </Text>
          <Text color="labelTertiary" size="17pt / 135%" weight="semibold">
            {content.description}
          </Text>
        </Box>
        <Box gap={16}>
          <CashActionButton
            label={content.primary.label}
            loading={isInProgress}
            onPress={content.primary.onPress}
            testID="enable-solana-sheet-primary"
          />
          {content.dismissLabel ? (
            <CashActionButton
              disabled={isInProgress}
              label={content.dismissLabel}
              onPress={goBack}
              testID="enable-solana-sheet-dismiss"
              variant="plain"
            />
          ) : null}
        </Box>
      </Box>
    </PanelSheet>
  );
});
