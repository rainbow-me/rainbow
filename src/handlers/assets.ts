import { Contract } from '@ethersproject/contracts';

import { type AddressOrEth } from '@/__swaps__/types/assets';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type ChainId } from '@/features/network/types/backendNetworks';
import { type SupportedChainId } from '@/features/network/types/supportedChainId';
import { NATIVE_SOL_ADDRESS } from '@/features/solana/constants/assets';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { convertAmountToBalanceDisplay, convertRawAmountToDecimalFormat } from '@/helpers/utilities';
import erc20ABI from '@/references/erc20-abi.json';
import isLowerCaseMatch from '@/utils/isLowerCaseMatch';

export function isNativeAsset(address: AddressOrEth | string, chainId: SupportedChainId) {
  if (chainId === SOLANA_CHAIN_ID) return address === NATIVE_SOL_ADDRESS;
  const nativeAsset = useBackendNetworksStore.getState().getChainsNativeAsset()[chainId];
  if (!nativeAsset) return false;
  return isLowerCaseMatch(nativeAsset.address, address);
}

export async function getOnchainAssetBalance({ address, decimals, symbol }: any, userAddress: any, chainId: ChainId, provider: any) {
  // Check if it's the native chain asset
  if (isNativeAsset(address, chainId)) {
    return getOnchainNativeAssetBalance({ decimals, symbol }, userAddress, provider);
  }
  return getOnchainTokenBalance({ address, decimals, symbol }, userAddress, provider);
}

async function getOnchainTokenBalance({ address, decimals, symbol }: any, userAddress: any, provider: any) {
  try {
    const tokenContract = new Contract(address, erc20ABI, provider);
    const balance = await tokenContract.balanceOf(userAddress);
    const tokenBalance = convertRawAmountToDecimalFormat(balance.toString(), decimals);
    const displayBalance = convertAmountToBalanceDisplay(tokenBalance, {
      // @ts-expect-error ts-migrate(2345) FIXME: Argument of type '{ address: any; decimals: any; s... Remove this comment to see the full error message
      address,
      decimals,
      symbol,
    });

    return {
      amount: tokenBalance,
      display: displayBalance,
    };
  } catch (e) {
    return null;
  }
}

async function getOnchainNativeAssetBalance({ decimals, symbol }: any, userAddress: any, provider: any) {
  try {
    const balance = await provider.getBalance(userAddress);
    const tokenBalance = convertRawAmountToDecimalFormat(balance.toString(), decimals);
    const displayBalance = convertAmountToBalanceDisplay(tokenBalance, {
      decimals,
      symbol,
    });

    return {
      amount: tokenBalance,
      display: displayBalance,
    };
  } catch (e) {
    return null;
  }
}
