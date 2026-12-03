import { createDerivedStore } from '@storesjs/stores';

import { type SupportedCurrencyKey } from '@/features/currency/supportedCurrencies';
import { convertAmountToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import { useHyperliquidBalance } from '@/features/perps/stores/derived/useHyperliquidBalance';
import { usePolymarketAccountValueSummary } from '@/features/polymarket/stores/derived/usePolymarketAccountValueSummary';
import { usePositionsStore } from '@/features/positions/stores/positionsStore';
import { useSolanaBalancesAddress } from '@/features/solana/data/solanaBalancesStore';
import { useSolanaWalletBalance } from '@/features/solana/data/solanaWalletBalanceStore';
import { useWalletAssetsStore } from '@/features/wallet/data/walletAssetsStore';
import { add, greaterThan, multiply, subtract } from '@/helpers/utilities';
import type { UserAssetsState } from '@/state/assets/types';
import { useUserAssetsStore } from '@/state/assets/userAssets';
import { userAssetsStoreManager } from '@/state/assets/userAssetsStoreManager';
import { useClaimablesStore } from '@/state/claimables/claimables';
import { useLiveTokensStore } from '@/state/liveTokens/liveTokensStore';
import type { LiveTokensData } from '@/state/liveTokens/types';
import { isTrustedLiveToken } from '@/state/liveTokens/utils';

let previousBalance: { address: string; solanaAddress: string | null; currency: SupportedCurrencyKey; display: string } | undefined;

export const useLiveWalletBalance = createDerivedStore(
  $ => {
    const liveTokens = $(useLiveTokensStore, s => s.tokens);
    const initialBalance = $(useWalletAssetsStore, s => s.balance);
    const userAssets = $(useWalletAssetsStore, s => s.assets);
    const isInitialLoad = $(useUserAssetsStore, s => s.isInitialLoad());
    const hiddenAssets = $(useUserAssetsStore, s => s.hiddenAssets);
    const nativeCurrency = $(userAssetsStoreManager, s => s.currency);
    const isFetching = $(useUserAssetsStore, state => state.status === 'loading');
    const address = $(useUserAssetsStore, state => state.address);
    const solanaAddress = $(useSolanaBalancesAddress);
    const solanaBalance = $(useSolanaWalletBalance);

    const perpsBalanceNative = $(useHyperliquidBalance);
    const claimablesBalance = $(useClaimablesStore, s => s.getBalance());
    const positionsBalance = $(usePositionsStore, s => s.getBalance());
    const polymarketAccountValue = $(usePolymarketAccountValueSummary, s => s.totalValueNative);

    if (previousBalance && (previousBalance.address !== address || previousBalance.solanaAddress !== solanaAddress)) {
      previousBalance = undefined;
    }
    // Keep the whole formatted total until the new currency is ready, without mixing currency values.
    if (solanaAddress && previousBalance && previousBalance.currency !== nativeCurrency && (solanaBalance === undefined || isFetching)) {
      return previousBalance.display;
    }

    if (!initialBalance && isInitialLoad) return null;

    const liveAssetBalance = initialBalance ? add(initialBalance, calculateDifference(liveTokens, userAssets, hiddenAssets)) : '0';
    const otherBalances = add(add(add(positionsBalance, claimablesBalance), perpsBalanceNative), polymarketAccountValue);
    const totalBalanceAmount = add(add(liveAssetBalance, otherBalances), solanaBalance ?? '0');

    const display = convertAmountToNativeDisplay(totalBalanceAmount, nativeCurrency);
    previousBalance = { address, solanaAddress, currency: nativeCurrency, display };
    return display;
  },

  { debounce: 250, lockDependencies: true }
);

function calculateDifference(
  liveTokens: LiveTokensData,
  userAssets: UserAssetsState['userAssets'],
  hiddenAssets: UserAssetsState['hiddenAssets']
): string {
  let valueDifference = '0';

  for (const tokenId in liveTokens) {
    const asset = userAssets.get(tokenId);
    if (!asset || hiddenAssets.has(tokenId)) continue;

    const token = liveTokens[tokenId];
    if (!isTrustedLiveToken(token)) continue;

    const liquidityCap = token.reliability.metadata.liquidityCap;
    let liveBalance = multiply(token.price, asset.balance.amount);
    if (greaterThan(liveBalance, liquidityCap)) liveBalance = liquidityCap;

    valueDifference = add(valueDifference, subtract(liveBalance, asset.native.balance.amount));
  }

  return valueDifference;
}
