import React, { memo } from 'react';

import { InlineBadge } from '@/components/InlineBadge';
import { Bleed } from '@/design-system';

export const LeverageBadge = memo(function LeverageBadge({ leverage }: { leverage: number }) {
  return (
    <Bleed vertical="6px">
      <InlineBadge>{`${leverage}x`}</InlineBadge>
    </Bleed>
  );
});
