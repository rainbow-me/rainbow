import { beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '@/logger';

import { branchListener } from './branch';

type BranchEvent = { error: string | null; params: Record<string, unknown>; uri: string | null };

const { subscribe } = vi.hoisted(() => ({
  subscribe: vi.fn<(callback: (event: BranchEvent) => void) => () => void>(() => () => undefined),
}));

vi.mock('react-native-branch', () => ({ default: { subscribe } }));
vi.mock('@/analytics', () => ({ analytics: {} }));
vi.mock('@/env', () => ({ IS_TEST: false }));
vi.mock('@/logger', () => ({
  logger: { debug: vi.fn(), warn: vi.fn(), DebugContext: {} },
  RainbowError: class RainbowError extends Error {},
}));
vi.mock('@/storage', () => ({ device: { get: () => true } }));

const MISSING_PAYLOAD_WARNING = '[branchListener]: received no params or URI when handling event';

async function emit(event: BranchEvent) {
  const handleOpenLinkingURL = vi.fn<(url: string) => void>();
  await branchListener(handleOpenLinkingURL);
  subscribe.mock.calls[0][0](event);
  return handleOpenLinkingURL;
}

describe('branchListener', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    {
      name: 'does not warn for a known network error',
      error: 'Trouble reaching the Branch servers, please try again shortly.',
      warnings: [],
    },
    {
      name: 'warns only about the error when it is unknown',
      error: 'Unexpected session failure',
      warnings: [['[branchListener]: error when handling event', { error: 'Unexpected session failure' }]],
    },
    {
      name: 'warns about the missing payload when there is no error',
      error: null,
      warnings: [[MISSING_PAYLOAD_WARNING, { params: {}, uri: null }]],
    },
  ])('$name', async ({ error, warnings }) => {
    const handleOpenLinkingURL = await emit({ error, params: {}, uri: null });

    expect(vi.mocked(logger.warn).mock.calls).toEqual(warnings);
    expect(handleOpenLinkingURL).not.toHaveBeenCalled();
  });

  it('opens the URI when the session fails with empty params', async () => {
    const uri = 'https://rnbwapp.com/example?source=test';

    const handleOpenLinkingURL = await emit({ error: 'Unexpected session failure', params: {}, uri });

    expect(handleOpenLinkingURL.mock.calls).toEqual([[uri]]);
  });
});
