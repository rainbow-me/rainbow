import { expect, it, vi } from 'vitest';

import { canUseDelegatedExecution } from '@/features/delegation/utils/willDelegate';
import { delegation } from '@rainbow-me/solana-sdk';

import { configureSolanaMvpSdk, isSmartWalletSettingCurrent, syncSmartWalletSetting } from './mvpSdk';

vi.mock('react-native-dotenv', () => ({
  RAINBOW_RELAY_API_KEY: 'test',
  RAINBOW_RELAY_URL: 'https://reference-relay.example.invalid',
  RAINBOW_RELAY_QUOTE_SIGNER: '0x0000000000000000000000000000000000000001',
}));
vi.mock('@/features/delegation/utils/willDelegate', () => ({ canUseDelegatedExecution: vi.fn() }));
vi.mock('@/features/wallet/data/enableSolanaAccount', () => ({ getSolanaSource: vi.fn() }));
vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({ get: vi.fn(() => new Promise(() => {})) }) }));
vi.mock('@/state/wallets/walletsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useWalletsStore: createBaseStore(() => ({ accountAddress: null })) };
});
vi.mock('@/logger', () => ({ logger: { DebugContext: { sdk: 'sdk' }, createServiceLogger: () => ({}) } }));

const ADDRESS = '0x0000000000000000000000000000000000000002';

it('applies the saved Smart Wallet setting to the real preview SDK', async () => {
  configureSolanaMvpSdk();
  vi.mocked(canUseDelegatedExecution).mockReturnValue(false);
  await syncSmartWalletSetting(ADDRESS);
  expect(delegation.isEnabled(ADDRESS)).toBe(false);
  expect(isSmartWalletSettingCurrent(ADDRESS)).toBe(true);

  vi.mocked(canUseDelegatedExecution).mockReturnValue(true);
  expect(isSmartWalletSettingCurrent(ADDRESS)).toBe(false);
  await syncSmartWalletSetting(ADDRESS);
  expect(delegation.isEnabled(ADDRESS)).toBe(true);
});
