import { describe, expect, test } from 'vitest';

import { type OpenPositionPrerequisite } from '@/features/perps/hooks/useOpenPositionPrerequisite';

import { getTradePerpDestination, type TradePerpDestination } from './tradePerpDestination';

const DEPOSIT: OpenPositionPrerequisite = { type: 'deposit', label: 'Deposit', navigate: () => undefined };

describe('getTradePerpDestination', () => {
  test.each<[string, boolean, OpenPositionPrerequisite | undefined, TradePerpDestination]>([
    ['funded, no position', false, undefined, { type: 'new_position' }],
    ['unfunded, no position', false, DEPOSIT, { type: 'funding', funding: DEPOSIT }],
    ['open position', true, undefined, { type: 'position' }],
    ['open position using all of the perps balance', true, DEPOSIT, { type: 'position' }],
  ])('%s', (_, hasPosition, funding, expected) => {
    expect(getTradePerpDestination(hasPosition, funding)).toEqual(expected);
  });
});
