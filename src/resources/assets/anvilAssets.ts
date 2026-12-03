import { type Address } from 'viem';

import { ChainId } from '@/features/network/types/backendNetworks';
import { getErc20Balance } from '@/features/token/data/api/erc20Read';
import { getProvider } from '@/handlers/web3';
import { convertRawAmountToDecimalFormat, multiply } from '@/helpers/utilities';
import { logger, RainbowError } from '@/logger';
import { ETH_ADDRESS } from '@/references/constants';
import { anvilAssets } from '@/references/testnet-assets-by-chain';
import { type UserAsset } from '@/state/assets/types';

/**
 * Fetches balances for the mainnet assets configured for Anvil. Returns null if a balance read fails.
 */
export async function fetchAnvilUserAssets(address: Address): Promise<UserAsset[] | null> {
  const provider = getProvider({ chainId: ChainId.mainnet });

  try {
    return await Promise.all(
      anvilAssets.map(async asset => {
        const balance =
          asset.address === ETH_ADDRESS
            ? await provider.getBalance(address)
            : await getErc20Balance({ owner: address, provider, tokenAddress: asset.address });

        const quantity = balance.toString();
        const amount = convertRawAmountToDecimalFormat(quantity, asset.decimals);
        return { asset, quantity, smallBalance: false, value: multiply(amount, asset.price.value) };
      })
    );
  } catch (error) {
    logger.error(new RainbowError('[anvilAssets]: Failed to fetch balances', error));
    return null;
  }
}
