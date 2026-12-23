import { type ParsedAddressAsset } from '@/entities/tokens';

import { type SolanaBalance } from './balances';

// The legacy display model uses string prices; retain the backend holding valuation.
export function toParsedSolanaAsset(balance: SolanaBalance): ParsedAddressAsset {
  return {
    ...balance,
    network: 'solana',
    name: balance.name ?? '',
    symbol: balance.symbol ?? '',
    price: { value: balance.native.price?.amount, relative_change_24h: balance.relativeChange24h ?? 0 },
    native: {
      balance: balance.native.balance,
      price: balance.native.price && { amount: String(balance.native.price.amount), display: balance.native.price.display },
      change: balance.relativeChange24h?.toString(),
    },
  };
}
