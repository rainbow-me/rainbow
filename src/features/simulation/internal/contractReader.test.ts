import { encodeErrorResult, parseAbi } from 'viem';
import { expect, it } from 'vitest';

import { decodeReaderResult } from './contractReader';

it('rejects an otherwise valid reader response that omits a requested result', () => {
  const abi = parseAbi(['error ReadResults((bool exists, bool success, bytes data)[] results)']);
  const empty = encodeErrorResult({ abi, args: [[]] });

  expect(() => decodeReaderResult(empty, 1)).toThrow('incomplete read batch');
});
