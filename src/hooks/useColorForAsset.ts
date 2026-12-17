import { useMemo } from 'react';

import { isHex, keccak256, stringToHex } from 'viem';

import { getHighContrastColor } from '@/design-system/color/getHighContrastColor';
import { getUniqueId } from '@/entities/assetId';
import type { ParsedAddressAsset } from '@/entities/tokens';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { getAssetColorData } from '@/resources/assets/assetColorData';
import { useTheme } from '@/theme/ThemeContext';
import isETH from '@/utils/isETH';

import { lightModeThemeColors } from '../styles/colors';
import { usePersistentDominantColorFromImage } from './usePersistentDominantColorFromImage';

type AssetColorInput = Partial<Pick<ParsedAddressAsset, 'address' | 'chainId' | 'uniqueId' | 'mainnet_address' | 'icon_url'>> & {
  colors?: ParsedAddressAsset['colors'] | null;
  iconUrl?: string | null;
};

export default function useColorForAsset(
  asset: AssetColorInput = {},
  fallbackColor: string | undefined = undefined,
  forceLightMode = false,
  forceETHColor = false
) {
  const { isDarkMode: isDarkModeTheme, colors } = useTheme();
  const assetId =
    asset.uniqueId ||
    (asset.address && asset.chainId === SOLANA_CHAIN_ID
      ? getUniqueId(asset.address, asset.chainId)
      : asset.mainnet_address || asset.address);
  const accountAsset = getAssetColorData(assetId);
  const resolvedAddress = asset?.mainnet_address || asset?.address || accountAsset?.address;

  const derivedColor = usePersistentDominantColorFromImage(accountAsset?.icon_url || asset.icon_url || asset.iconUrl);
  const isDarkMode = forceLightMode || isDarkModeTheme;

  const colorDerivedFromAddress = useMemo(() => {
    if (!resolvedAddress) {
      return undefined;
    }

    const color = isETH(resolvedAddress)
      ? isDarkMode
        ? forceETHColor
          ? colors.appleBlue
          : colors.brighten(lightModeThemeColors.dark)
        : colors.dark
      : colors.avatarBackgrounds[
          getDeterministicIndex({
            seed: asset.chainId === SOLANA_CHAIN_ID ? resolvedAddress : resolvedAddress.toLowerCase(),
            length: colors.avatarBackgrounds.length,
          })
        ];
    return color;
  }, [asset.chainId, colors, forceETHColor, isDarkMode, resolvedAddress]);

  return useMemo(() => {
    const candidates = isETH(resolvedAddress)
      ? [colorDerivedFromAddress, fallbackColor ?? colors.blueGreyDark]
      : [
          asset?.colors?.primary,
          accountAsset?.colors?.primary,
          derivedColor,
          accountAsset?.colors?.fallback,
          fallbackColor,
          colorDerivedFromAddress ?? colors.blueGreyDark,
        ];

    for (const color of candidates) {
      if (!color) continue;
      if (isDarkMode) {
        try {
          return colors.isColorDark(color) ? colors.brighten(color) : color;
        } catch {
          continue;
        }
      }

      const adjusted = getHighContrastColor(color, false);
      if (adjusted) return adjusted;
    }
    return colors.blueGreyDark;
  }, [
    accountAsset?.colors?.fallback,
    accountAsset?.colors?.primary,
    asset?.colors?.primary,
    colorDerivedFromAddress,
    colors,
    derivedColor,
    fallbackColor,
    isDarkMode,
    resolvedAddress,
  ]);
}

function getDeterministicIndex({ seed, length }: { seed: string; length: number }): number {
  if (!seed || length <= 0) return 0;

  const normalizedSeed = seed.trim();
  const sourceHex = isHex(normalizedSeed) ? normalizedSeed : keccak256(stringToHex(normalizedSeed));
  const tailHex = sourceHex.replace('0x', '').slice(-8);
  const hashNumber = Number.parseInt(tailHex, 16);

  return Number.isNaN(hashNumber) ? 0 : hashNumber % length;
}
