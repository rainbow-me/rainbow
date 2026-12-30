import React, { useCallback } from 'react';

import { LiveTokenText } from '@/components/live-token-text/LiveTokenText';
import { type LiveTokenValueOptions } from '@/components/live-token-text/useLiveTokenValue';
import { hasDisplayablePrice } from '@/features/perps/utils/hasDisplayablePrice';

type LivePriceProps = Pick<LiveTokenValueOptions, 'selector' | 'tokenId'> & {
  /** Already formatted; also shown while the live price isn't usable */
  fallback: string;
  format: (price: string) => string;
};

export function LivePrice({ fallback, format, selector, tokenId }: LivePriceProps) {
  const formatPrice = useCallback((value: string) => (hasDisplayablePrice(value) ? format(value) : fallback), [fallback, format]);

  return (
    <LiveTokenText
      align="right"
      color="label"
      fallback={fallback}
      fallbackUpdatedAt={0}
      format={formatPrice}
      numberOfLines={1}
      selector={selector}
      size="17pt"
      tokenId={tokenId}
      weight="bold"
    />
  );
}
