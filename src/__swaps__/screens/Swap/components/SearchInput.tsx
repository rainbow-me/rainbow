import React from 'react';

import { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { NavigationSteps } from '@/__swaps__/screens/Swap/hooks/useSwapNavigation';
import { useSwapContext } from '@/__swaps__/screens/Swap/providers/swap-context';
import { useSwapsSearchStore } from '@/__swaps__/screens/Swap/resources/search/searchV2';
import { getColorValueForThemeWorklet } from '@/__swaps__/utils/swaps';
import { SearchInput as BaseSearchInput } from '@/components/token-search/SearchInput';
import { getTokenSearchButtonWrapperStyle } from '@/components/token-search/styles';
import { useColorMode } from '@/design-system';
import { foregroundColors } from '@/design-system/color/palettes';
import * as i18n from '@/languages';
import { userAssetsSearchActions } from '@/state/assets/userAssetsSearch';

const onOutputSearchQueryChange = (text: string) => useSwapsSearchStore.setState({ searchQuery: text });

export const SearchInput = ({ output }: { output: boolean }) => {
  const {
    inputProgress,
    inputSearchRef,
    outputProgress,
    outputSearchRef,
    internalSelectedInputAsset,
    internalSelectedOutputAsset,
    SwapNavigation,
  } = useSwapContext();
  const { isDarkMode } = useColorMode();

  const progress = output ? outputProgress : inputProgress;
  const isSearchFocused = useDerivedValue(() => progress.value === NavigationSteps.SEARCH_FOCUSED);
  const isTokenListFocused = useDerivedValue(() => progress.value === NavigationSteps.TOKEN_LIST_FOCUSED);
  const isAssetSelected = useDerivedValue(() => !!(output ? internalSelectedOutputAsset.value : internalSelectedInputAsset.value));

  const selectedAsset = output ? internalSelectedOutputAsset : internalSelectedInputAsset;
  const isPasteMode = useDerivedValue(() => output && isTokenListFocused.value && !selectedAsset.value);
  const buttonStyle = useAnimatedStyle(() => ({
    color: getColorValueForThemeWorklet(isPasteMode.value ? foregroundColors.blue : selectedAsset.value?.highContrastColor, isDarkMode),
  }));
  const buttonWrapperStyle = useAnimatedStyle(() =>
    getTokenSearchButtonWrapperStyle({
      color: getColorValueForThemeWorklet(isPasteMode.value ? foregroundColors.blue : selectedAsset.value?.highContrastColor, isDarkMode),
      isDarkMode,
      pasteMode: isPasteMode.value,
    })
  );

  return (
    <BaseSearchInput
      onCancelOrClosePressWorklet={SwapNavigation.handleExitSearch}
      onSearchFocusWorklet={output ? SwapNavigation.handleFocusOutputSearch : SwapNavigation.handleFocusInputSearch}
      onSearchQueryChange={output ? onOutputSearchQueryChange : userAssetsSearchActions.setSearchQuery}
      placeholder={output ? i18n.t(i18n.l.swap.find_a_token_to_buy) : i18n.t(i18n.l.swap.search_your_tokens)}
      enablePaste={output}
      showButtonWhenNoAsset={output}
      isSearchFocused={isSearchFocused}
      isTokenListFocused={isTokenListFocused}
      searchInputRef={output ? outputSearchRef : inputSearchRef}
      isAssetSelected={isAssetSelected}
      animatedButtonStyles={{ buttonStyle, buttonWrapperStyle }}
    />
  );
};
