import React, { memo, useCallback, useMemo, useState } from 'react';
import { InteractionManager, StyleSheet, type Insets } from 'react-native';

import Animated, { useAnimatedRef, useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { COIN_ROW_WITH_PADDING_HEIGHT, CoinRow } from '@/__swaps__/screens/Swap/components/CoinRow';
import { ListEmpty } from '@/__swaps__/screens/Swap/components/TokenList/ListEmpty';
import { useSwapContext } from '@/__swaps__/screens/Swap/providers/swap-context';
import { useSwapHoldings, useSwapHoldingSearchResults } from '@/__swaps__/screens/Swap/resources/swapUserAssets';
import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { analytics } from '@/analytics';
import { NAVBAR_HEIGHT_WITH_PADDING } from '@/components/navbar/constants';
import { TOKEN_SEARCH_FOCUSED_INPUT_HEIGHT } from '@/components/token-search/constants';
import { useDelayedMount } from '@/hooks/useDelayedMount';
import * as i18n from '@/languages';
import { userAssetsSearchActions } from '@/state/assets/userAssetsSearch';
import { swapsStore } from '@/state/swaps/swapsStore';
import { DEVICE_WIDTH } from '@/utils/deviceUtils';

import { EXPANDED_INPUT_HEIGHT } from '../../constants';
import { ChainSelection } from './ChainSelection';

const SCROLL_INDICATOR_INSETS = {
  focused: {
    bottom: 28 + (EXPANDED_INPUT_HEIGHT - TOKEN_SEARCH_FOCUSED_INPUT_HEIGHT),
  },
  unfocused: {
    bottom: 28,
  },
};

const getItemLayout = (_: ArrayLike<string> | null | undefined, index: number) => ({
  length: COIN_ROW_WITH_PADDING_HEIGHT,
  offset: COIN_ROW_WITH_PADDING_HEIGHT * index,
  index,
});

const isInitialInputAssetNull = () => {
  return !swapsStore.getState().inputAsset;
};

export const TokenToSellList = () => {
  const [skipDelayedMount] = useState(() => isInitialInputAssetNull());
  const shouldMount = useDelayedMount({ skipDelayedMount });

  return shouldMount ? <TokenToSellListComponent /> : null;
};

const MemoizedCoinRow = memo(CoinRow) as typeof CoinRow;

const TokenToSellListComponent = () => {
  const { inputProgress, selectListAsset } = useSwapContext();

  const userAssetIds = useSwapHoldingSearchResults();
  const userAssets = useSwapHoldings();

  const handleSelectToken = useCallback(
    (token: SwapTokenListAsset | null) => {
      if (!token) return;

      selectListAsset(token, false);

      const inputSearchQuery = userAssetsSearchActions.getSearchQuery();
      setTimeout(() => {
        InteractionManager.runAfterInteractions(() => {
          // track what search query the user had prior to selecting an asset
          if (inputSearchQuery.length) {
            analytics.track(analytics.event.swapsSearchedForToken, {
              query: inputSearchQuery,
              type: 'input',
            });
          }
        });
      }, 200);
    },
    [selectListAsset]
  );

  const animatedListPadding = useAnimatedStyle(() => {
    const isFocused = inputProgress.value === 2;
    const bottomPadding = isFocused ? EXPANDED_INPUT_HEIGHT - TOKEN_SEARCH_FOCUSED_INPUT_HEIGHT : 0;
    return { height: bottomPadding };
  });

  const scrollIndicatorInsets = useDerivedValue<Insets | undefined>(() => {
    const isFocused = inputProgress.value === 2;
    return SCROLL_INDICATOR_INSETS[isFocused ? 'focused' : 'unfocused'];
  });

  const renderItem = useCallback(
    ({ item: uniqueId }: { item: string }) => {
      const asset = userAssets.get(uniqueId);
      if (!asset) return null;
      return (
        <MemoizedCoinRow
          asset={asset}
          onPress={handleSelectToken}
          subtitle={asset.balance.display}
          balance={asset.native.balance.display}
        />
      );
    },
    [handleSelectToken, userAssets]
  );

  const listFooter = useMemo(() => {
    return <Animated.View style={[animatedListPadding, styles.listFooter]} />;
  }, [animatedListPadding]);

  const animatedRef = useAnimatedRef<Animated.FlatList<string>>();

  return (
    <>
      <ChainSelection allText={i18n.t(i18n.l.exchange.all_networks)} animatedRef={animatedRef} output={false} />
      <Animated.FlatList
        ListEmptyComponent={<ListEmpty />}
        ListFooterComponent={listFooter}
        contentContainerStyle={styles.contentContainer}
        data={userAssetIds}
        getItemLayout={getItemLayout}
        initialNumToRender={10}
        keyExtractor={uniqueId => uniqueId}
        keyboardShouldPersistTaps="always"
        maxToRenderPerBatch={8}
        ref={animatedRef}
        renderItem={renderItem}
        scrollIndicatorInsets={scrollIndicatorInsets}
        style={styles.list}
        windowSize={3}
      />
    </>
  );
};

const styles = StyleSheet.create({
  contentContainer: {
    paddingBottom: 16,
  },
  list: {
    height: EXPANDED_INPUT_HEIGHT - NAVBAR_HEIGHT_WITH_PADDING,
    width: DEVICE_WIDTH - 24,
  },
  listFooter: {
    width: '100%',
  },
});
