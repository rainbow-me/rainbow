import { expect, it } from 'vitest';

import { displaySymbol } from './tokenDisplay';

const token = '0x0000000000000000000000000000000000000044';

it.each([
  ['\u202eUS\u200b\nDC ', 'US DC'],
  ['\u2067\ufe0f\u2800 ', token],
  ['🌈'.repeat(24), '🌈'.repeat(24)],
  ['🌈'.repeat(25), `${'🌈'.repeat(24)}…`],
])('renders token symbol %j as %j', (symbol, label) => {
  expect(displaySymbol(symbol, token)).toBe(label);
});
