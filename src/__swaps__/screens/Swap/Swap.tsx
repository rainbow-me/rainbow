import React, { memo, useEffect } from 'react';

import { parseAssetAndExtend } from '@/__swaps__/utils/swaps';
import { clearCustomGasSettings } from '@/features/gas/hooks/useCustomGas';
import { ChainId } from '@/features/network/types/backendNetworks';
import { useSolanaBalancesAddress } from '@/features/solana/data/solanaBalancesStore';
import { useSolanaSwapSelection } from '@/features/solana/data/swapSelection';
import { userAssetsActions } from '@/state/assets/userAssets';
import { userAssetsSearchActions } from '@/state/assets/userAssetsSearch';
import { useSponsoredSwapStore } from '@/state/swaps/sponsoredSwapStore';
import { useSwapsStore } from '@/state/swaps/swapsStore';
import { useWalletsStore } from '@/state/wallets/walletsStore';

import { SwapScreenLayout } from './components/SwapScreenLayout';
import { SwapProvider } from './providers/swap-provider';
import { useSwapsSearchStore } from './resources/search/searchV2';

/** README
 * This screen is largely driven by Reanimated and Gesture Handler, which
 * allows the UI to respond instantly when the user types into one of the four
 * swap inputs or drags the slider (these together make up the inputMethods).
 *
 * We use Gesture Handler for buttons and elements (number pad keys, the slider),
 * that when pressed or interacted with, need to modify an Animated value. We do
 * this to bypass the JS thread when responding to user input, which avoids all
 * bridge-related bottlenecks and the resulting UI lag.
 *
 * We rely on Reanimated's useAnimatedReaction to observe changes to any of the
 * input values (the inputValues), and then respond as needed depending on the
 * entered value and the inputMethod associated with the change.
 * (useAnimatedReaction is like a useEffect, but it runs on the UI thread and can
 * respond instantly to changes in Animated values.)
 *
 * We use worklets to update and format values on the UI thread in real time.
 * Only after a user has modified one of the inputValues or released the slider,
 * will the updated quote parameters be sent to the JS thread, where a new quote
 * is fetched and the response is sent back to the UI thread.
 *
 * Up until that point, all user input and associated UI updates are handled on
 * the UI thread, and values in the UI are updated via Animated shared values
 * that are passed to AnimatedText components (equivalent to the Text component,
 * but capable of directly rendering Animated shared values).
 *
 * The implication of this is that once the UI is initialized, even if the JS
 * thread is fully blocked, it won't block user input, and it won't block the UI.
 * The UI will remain responsive up until it needs the result of a quote from the
 * JS thread.
 *
 * This approach has the added benefit of eliminating tons of otherwise necessary
 * re-renders, which further increases the speed of the swap flow.
 *
 * tldr, ⚡️ it's fast ⚡️
 */

export const SwapScreen = memo(
  function SwapScreen() {
    useCleanupOnUnmount();
    const solanaAddress = useSolanaBalancesAddress();
    const accountKey = useWalletsStore(state => `${state.selected?.id}:${state.accountAddress.toLowerCase()}`);
    const selection = useSolanaSwapSelection(state => state.selection);
    useEffect(() => () => useSolanaSwapSelection.setState({ selection: null }), []);
    useEffect(() => {
      if (selection && (selection.address !== solanaAddress || selection.accountKey !== accountKey))
        useSolanaSwapSelection.setState({ selection: null });
    }, [selection, solanaAddress, accountKey]);
    const activeSelection = selection && selection.address === solanaAddress && selection.accountKey === accountKey ? selection : undefined;
    return (
      <SwapProvider selection={activeSelection}>
        <SwapScreenLayout />
      </SwapProvider>
    );
  },
  () => true
);

const useCleanupOnUnmount = () => {
  useEffect(() => {
    return () => {
      const preferredChainId = useSwapsStore.getState().preferredNetwork;
      const defaultInputAsset = userAssetsActions.getHighestValueAsset({ nativeAsset: 'preferred', preferredChainId });

      useSwapsStore.setState(state => {
        const didInputAssetChange = state.inputAsset?.uniqueId !== defaultInputAsset?.uniqueId;
        const inputAsset = didInputAssetChange ? parseAssetAndExtend({ asset: defaultInputAsset }) : state.inputAsset;
        return {
          inputAsset,
          isSwapsOpen: false,
          outputAsset: null,
          quote: null,
          rewardsEstimate: null,
          selectedOutputChainId: inputAsset?.chainId ?? state.preferredNetwork ?? ChainId.mainnet,
        };
      });

      useSwapsSearchStore.setState(state => (state.searchQuery.length ? { searchQuery: '' } : state));
      userAssetsSearchActions.reset();
      useSponsoredSwapStore.setState({ queryCache: {} });

      clearCustomGasSettings();
    };
  }, []);
};
