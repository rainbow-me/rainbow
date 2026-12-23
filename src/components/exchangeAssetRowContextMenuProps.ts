import { Platform, type NativeSyntheticEvent } from 'react-native';

import { startCase } from 'lodash';
import { triggerHaptics } from 'react-native-turbo-haptics';

import { formatAddressForDisplay } from '@/features/address/core/formatAddress';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { getBlockExplorer, openTokenInBlockExplorer } from '@/features/network/utils/blockExplorer';
import { showActionSheetWithOptions } from '@/framework/ui/utils/actionsheet';
import { setClipboard } from '@/hooks/useClipboard';
import * as i18n from '@/languages';

const buildBlockExplorerAction = (chainId: SupportedChainId) => {
  const blockExplorerText = i18n.t(i18n.l.exchange.coin_row.view_on, {
    blockExplorerName: startCase(getBlockExplorer({ chainId })),
  });
  return {
    actionKey: CoinRowActionsEnum.blockExplorer,
    actionTitle: blockExplorerText,
    icon: {
      iconType: 'SYSTEM',
      iconValue: Platform.OS === 'ios' ? 'link' : null,
    },
  };
};

const CoinRowActionsEnum = {
  blockExplorer: 'blockExplorer',
  copyAddress: 'copyAddress',
};

const CoinRowActions = {
  [CoinRowActionsEnum.copyAddress]: {
    actionKey: CoinRowActionsEnum.copyAddress,
    get actionTitle() {
      return i18n.t(i18n.l.wallet.action.copy_contract_address);
    },
    icon: {
      iconType: 'SYSTEM',
      iconValue: Platform.OS === 'ios' ? 'doc.on.doc' : null,
    },
  },
};

export default function contextMenuProps(item: any, onCopySwapDetailsText: (address: string) => void) {
  const handleCopyContractAddress = (address: string) => {
    triggerHaptics('selection');
    setClipboard(address);
    onCopySwapDetailsText(address);
  };

  const onPressAndroid = () => {
    const blockExplorerText = `View on ${startCase(getBlockExplorer({ chainId: item.chainId }))}`;
    const androidContractActions = [i18n.t(i18n.l.wallet.action.copy_contract_address), blockExplorerText, i18n.t(i18n.l.button.cancel)];

    showActionSheetWithOptions(
      {
        cancelButtonIndex: 2,
        options: androidContractActions,
        title: `${item?.name} (${item?.symbol})`,
      },
      idx => {
        if (idx === 0) {
          handleCopyContractAddress(item?.address);
        }
        if (idx === 1) {
          openTokenInBlockExplorer({
            address: item?.address,
            chainId: item.chainId,
          });
        }
      }
    );
  };

  const blockExplorerAction = buildBlockExplorerAction(item.chainId);
  const menuConfig = {
    menuItems: [
      blockExplorerAction,
      {
        ...CoinRowActions[CoinRowActionsEnum.copyAddress],
        discoverabilityTitle: formatAddressForDisplay(item?.address),
      },
    ],
    menuTitle: `${item?.name} (${item?.symbol})`,
  };

  const handlePressMenuItem = ({ nativeEvent: { actionKey } }: NativeSyntheticEvent<{ actionKey: string }>) => {
    if (actionKey === CoinRowActionsEnum.copyAddress) {
      handleCopyContractAddress(item?.address);
    } else if (actionKey === CoinRowActionsEnum.blockExplorer) {
      openTokenInBlockExplorer({
        address: item?.address,
        chainId: item.chainId,
      });
    }
  };
  return {
    menuConfig,
    ...(Platform.OS === 'android' ? { anchorAndroidMenuToRight: true, onPress: onPressAndroid } : {}),
    onPressMenuItem: handlePressMenuItem,
  };
}
