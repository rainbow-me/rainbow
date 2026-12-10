import { type ParsedAddressAsset } from '@/entities/tokens';
import { type NativeCurrencyKey } from '@/features/currency/types';
import { convertAmountToNativeDisplay } from '@/features/currency/utils/nativeDisplay';
import { type SolanaAddress } from '@/features/solana/core/address';
import { type SolanaBalance } from '@/features/solana/core/balances';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';

/** Adapt the canonical holding to the existing sheet without adding another asset store. */
export function solanaSheetAsset(balance: SolanaBalance, currency: NativeCurrencyKey): ParsedAddressAsset {
  const address = balance.uniqueId.slice(0, balance.uniqueId.lastIndexOf('_')) as SolanaAddress;
  return {
    address,
    chainId: SOLANA_CHAIN_ID,
    uniqueId: balance.uniqueId,
    network: 'solana',
    isNativeAsset: address === 'So11111111111111111111111111111111111111111',
    name: balance.name ?? '',
    symbol: balance.symbol ?? '',
    decimals: balance.decimals,
    icon_url: balance.iconUrl,
    balance: balance.balance,
    price: { value: balance.price, relative_change_24h: balance.relativeChange24h ?? 0 },
    native: {
      balance: balance.native.balance,
      price:
        balance.price === undefined
          ? undefined
          : { amount: String(balance.price), display: convertAmountToNativeDisplay(balance.price, currency) },
      change: String(balance.relativeChange24h ?? 0),
    },
  };
}
