import React, { useEffect, useMemo } from 'react';
import { Platform, Share } from 'react-native';

import Clipboard from '@react-native-clipboard/clipboard';

import { DropdownMenu, type MenuConfig, type MenuItem } from '@/components/DropdownMenu';
import { Box, TextIcon } from '@/design-system';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { buildTokenDeeplink } from '@/handlers/deeplinks';
import { EditAction } from '@/helpers/EditAction';
import useCoinListEditOptions, { useCoinListFinishEditingOptions } from '@/hooks/useCoinListEditOptions';
import * as i18n from '@/languages';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { THICK_BORDER_WIDTH } from '@/styles/constants';
import ethereumUtils from '@/utils/ethereumUtils';
import { openInBrowser } from '@/utils/openInBrowser';

import { useExpandedAssetSheetContext } from '../context/ExpandedAssetSheetContext';

// This is meant to for the context menu to be offset properly, but it does not work for the horizontal offset
const HIT_SLOP = 16;

const BUTTON_SIZE = 44;

const ContextMenuActions = {
  BlockExplorer: 'block_explorer',
  Share: 'share',
  Copy: 'copy',
  Pin: 'pin',
  Unpin: 'unpin',
  Hide: 'hide',
  Unhide: 'unhide',
} as const;

type ContextMenuAction = (typeof ContextMenuActions)[keyof typeof ContextMenuActions];

export function AssetContextMenu() {
  const { accentColors, basicAsset: asset, assetMetadata } = useExpandedAssetSheetContext();

  const isSolana = asset.chainId === SOLANA_CHAIN_ID;

  const { clearSelectedCoins, pushSelectedCoin, removePinnedCoin, addPinnedCoin } = useCoinListEditOptions();
  const setHiddenAssets = useUserAssetsStore(state => state.setHiddenAssets);

  const { currentAction } = useCoinListFinishEditingOptions();
  const chainLabels = useBackendNetworksStore(state => state.getChainsLabel());

  useEffect(() => {
    // Ensure this expanded state's asset is always actively inside
    // the CoinListEditOptions selection queue
    pushSelectedCoin(asset.uniqueId);

    // Clear CoinListEditOptions selection queue on unmount.
    return () => clearSelectedCoins();
  }, [asset, clearSelectedCoins, currentAction, pushSelectedCoin]);

  const menuConfig = useMemo<MenuConfig<ContextMenuAction>>(() => {
    const menuItems = [] as MenuItem<ContextMenuAction>[];

    if (asset.address && !asset.isNativeAsset) {
      menuItems.push({
        actionKey: ContextMenuActions.BlockExplorer,
        actionTitle: i18n.t(i18n.l.expanded_state.asset.menu.view_on, {
          blockExplorerName: isSolana ? 'Solscan' : ethereumUtils.getBlockExplorer({ chainId: asset.chainId }),
        }),
        icon: {
          iconType: 'SYSTEM',
          iconValue: 'network',
        },
      });
    }

    if (asset.address && !asset.isNativeAsset) {
      menuItems.push({
        actionKey: ContextMenuActions.Copy,
        actionTitle: i18n.t(i18n.l.expanded_state.asset.menu.copy_contract_address),
        actionSubtitle: asset.address.slice(0, 6) + '...' + asset.address.slice(-4),
        icon: {
          iconType: 'SYSTEM',
          iconValue: 'square.on.square',
        },
      });
    }

    if (!isSolana)
      menuItems.push({
        actionKey: ContextMenuActions.Share,
        actionTitle: i18n.t(i18n.l.expanded_state.asset.menu.share),
        icon: {
          iconType: 'SYSTEM',
          iconValue: 'square.and.arrow.up',
        },
      });

    if (currentAction === EditAction.unhide) {
      menuItems.push({
        actionKey: ContextMenuActions.Unhide,
        actionTitle: i18n.t(i18n.l.expanded_state.asset.menu.unhide),
        icon: {
          iconType: 'SYSTEM',
          iconValue: 'eye.slash',
        },
      });
    } else {
      menuItems.push({
        actionKey: ContextMenuActions.Hide,
        actionTitle: i18n.t(i18n.l.expanded_state.asset.menu.hide),
        icon: {
          iconType: 'SYSTEM',
          iconValue: 'eye.slash',
        },
      });
    }

    if (currentAction === EditAction.unpin) {
      menuItems.push({
        actionKey: ContextMenuActions.Unpin,
        actionTitle: i18n.t(i18n.l.expanded_state.asset.menu.unpin),
        icon: {
          iconType: 'SYSTEM',
          iconValue: 'pin',
        },
      });
    } else {
      menuItems.push({
        actionKey: ContextMenuActions.Pin,
        actionTitle: i18n.t(i18n.l.expanded_state.asset.menu.pin),
        icon: {
          iconType: 'SYSTEM',
          iconValue: 'pin',
        },
      });
    }

    return {
      menuItems,
    };
  }, [asset, currentAction, isSolana]);

  const handlePressMenuItem = (actionKey: ContextMenuAction) => {
    switch (actionKey) {
      case ContextMenuActions.Copy:
        Clipboard.setString(asset.address);
        break;
      case ContextMenuActions.Share: {
        const url =
          assetMetadata?.links?.rainbow?.url ??
          buildTokenDeeplink({
            networkLabel: chainLabels[asset.chainId],
            contractAddress: asset.address,
          });
        Share.share(
          Platform.OS === 'android'
            ? {
                message: url,
              }
            : {
                url,
              }
        );
        break;
      }
      case ContextMenuActions.BlockExplorer:
        if (isSolana) openInBrowser(`https://solscan.io/token/${asset.address}`);
        else ethereumUtils.openTokenEtherscanURL({ address: asset.address, chainId: asset.chainId });
        break;
      case ContextMenuActions.Pin:
        addPinnedCoin(asset.uniqueId);
        break;
      case ContextMenuActions.Unpin:
        removePinnedCoin(asset.uniqueId);
        break;
      case ContextMenuActions.Hide:
        setHiddenAssets([asset.uniqueId]);
        break;
      case ContextMenuActions.Unhide:
        setHiddenAssets([asset.uniqueId]);
        break;
    }
  };

  return (
    <Box style={{ margin: Platform.OS === 'android' ? 0 : -HIT_SLOP }}>
      <DropdownMenu<ContextMenuAction> menuConfig={menuConfig} onPressMenuItem={handlePressMenuItem}>
        <Box style={{ margin: Platform.OS === 'android' ? 0 : HIT_SLOP }}>
          <Box
            alignItems="center"
            height={BUTTON_SIZE}
            justifyContent="center"
            style={{
              backgroundColor: accentColors.opacity6,
              borderColor: accentColors.opacity6,
              borderRadius: BUTTON_SIZE / 2,
              borderWidth: THICK_BORDER_WIDTH,
            }}
            width={BUTTON_SIZE}
          >
            <TextIcon color={{ custom: accentColors.color }} containerSize={BUTTON_SIZE} size="icon 20px" weight="heavy">
              􀍠
            </TextIcon>
          </Box>
        </Box>
      </DropdownMenu>
    </Box>
  );
}
