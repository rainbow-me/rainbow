import { type AddressOrEth } from '@/__swaps__/types/assets';
import { DAI_ADDRESS, ETH_ADDRESS, USDC_ADDRESS } from '@/references/constants';

import type { PositionAsset } from '../../types';
import type { Asset } from '../../types/generated/common/asset';

const POSITION_ASSETS = {
  ETH: { address: ETH_ADDRESS, decimals: 18 },
  USDC: { address: USDC_ADDRESS, decimals: 6 },
  DAI: { address: DAI_ADDRESS, decimals: 18 },
  CRV: { address: '0xd533a949740bb3306d119cc777fa900ba034cd52', decimals: 18 },
  veCRV: { address: '0x5f3b5dfeb7b28cdbd7faba78963ee202a494e2a2', decimals: 18 },
  // Fictional tokens used by filtering and position-balance tests.
  MOCK: { address: '0x0000000000000000000000000000000000000001', decimals: 18 },
  DUST: { address: '0x0000000000000000000000000000000000000002', decimals: 18 },
  SMALL: { address: '0x0000000000000000000000000000000000000003', decimals: 18 },
  LP: { address: '0x0000000000000000000000000000000000000004', decimals: 18 },
} satisfies Record<string, { address: AddressOrEth; decimals: number }>;

export type MockPositionAssetSymbol = keyof typeof POSITION_ASSETS;

export function createMockPositionAsset(symbol: MockPositionAssetSymbol, price: number, overrides?: Partial<PositionAsset>): PositionAsset {
  const fixture = POSITION_ASSETS[symbol];
  const chainId = overrides?.chainId ?? 1;
  const address = overrides?.address ?? fixture.address;
  return {
    address,
    chainId,
    uniqueId: `${address}_${chainId}`,
    name: overrides?.name ?? symbol,
    symbol,
    decimals: overrides?.decimals ?? fixture.decimals,
    type: overrides?.type ?? 'erc20',
    icon_url: overrides?.icon_url ?? `https://example.com/$${symbol}.png`,
    network: overrides?.network ?? 'ethereum',
    mainnetAddress: overrides?.mainnetAddress ?? address,
    verified: overrides?.verified ?? true,
    transferable: overrides?.transferable ?? true,
    creationDate: overrides?.creationDate ?? '2024-01-01T00:00:00Z',
    colors: overrides?.colors ?? {
      primary: '#000000',
      fallback: '#ffffff',
      shadow: '#000000',
    },
    price: overrides?.price ?? {
      value: price,
      changed_at: undefined,
      relative_change_24h: 0,
    },
    networks: overrides?.networks ?? {},
    bridging: overrides?.bridging ?? undefined,
  };
}

export function createMockAsset(symbol: string, price: number, overrides?: Partial<Asset>): Asset {
  return {
    address: symbol.toLowerCase(),
    chainId: 1,
    name: symbol,
    symbol,
    decimals: 18,
    type: 'erc20',
    iconUrl: `https://example.com/${symbol}.png`,
    network: 'ethereum',
    mainnetAddress: symbol.toLowerCase(),
    verified: true,
    transferable: true,
    creationDate: '2024-01-01T00:00:00Z',
    colors: {
      primary: '#000000',
      fallback: '#ffffff',
    },
    price: {
      value: price,
      changedAt: undefined,
      relativeChange24h: 0,
    },
    networks: {},
    bridging: undefined,
    ...overrides,
  };
}
